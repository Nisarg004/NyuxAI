import { randomUUID } from "node:crypto";
import { and, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { articles, stories } from "@/lib/db/schema";
import { embedTexts, type TokenUsage, ZERO_USAGE } from "@/lib/llm";
import { matchStory, type StoryAnchor } from "@/lib/clustering";

const WINDOW_MS = 48 * 60 * 60 * 1000;
// Bounds one run's embedding spend if a long outage left a large backlog; the rest is picked up next run.
const MAX_EMBED_PER_RUN = 1500;

export type StoryIndexResult = {
  embedded: number;
  newStories: number;
  joined: number;
  usage: TokenUsage;
  error?: string;
};

// What gets embedded: the headline plus the start of the excerpt. Enough to identify an event,
// short enough that a day of ingest costs a fraction of a cent.
export function embeddingText(title: string, excerpt: string | null): string {
  return `${title}\n${(excerpt ?? "").slice(0, 400)}`.trim();
}

// Idempotent and self-healing: always works from "articles in the window that still lack an
// embedding / a story", so a run that failed halfway (or an outage) is finished by the next one.
// Bulk writes go through jsonb_to_recordset in chunks: one statement per chunk instead of one per
// row, because per-row round trips across regions pushed ingest past its 300s limit.
const WRITE_CHUNK = 200;

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += WRITE_CHUNK) out.push(rows.slice(i, i + WRITE_CHUNK));
  return out;
}

async function writeEmbeddings(rows: { id: string; vector: number[] }[]): Promise<void> {
  for (const chunk of chunks(rows)) {
    const payload = JSON.stringify(chunk.map((r) => ({ id: r.id, embedding: `{${r.vector.join(",")}}` })));
    await db.execute(sql`
      update ${articles} set embedding = v.embedding::real[]
      from jsonb_to_recordset(${payload}::jsonb) as v(id uuid, embedding text)
      where ${articles.id} = v.id`);
  }
}

type NewStory = { id: string; sector: string; canonicalArticleId: string; articleCount: number };

// `sourceIds` limits the run to those sources' articles and `embed` replaces the embedding call;
// both exist so tests can run against a shared database without touching real rows.
export async function indexRecentArticles(
  now = new Date(),
  opts: { embed?: typeof embedTexts; sourceIds?: string[] } = {},
): Promise<StoryIndexResult> {
  const embed = opts.embed ?? embedTexts;
  const scope = opts.sourceIds ? inArray(articles.sourceId, opts.sourceIds) : undefined;
  const since = new Date(now.getTime() - WINDOW_MS);
  const result: StoryIndexResult = { embedded: 0, newStories: 0, joined: 0, usage: ZERO_USAGE };

  const unembedded = await db
    .select({ id: articles.id, title: articles.title, excerpt: articles.excerpt })
    .from(articles)
    .where(and(isNull(articles.embedding), gte(articles.fetchedAt, since), scope))
    .limit(MAX_EMBED_PER_RUN);

  if (unembedded.length > 0) {
    const embedded = await embed(unembedded.map((a) => embeddingText(a.title, a.excerpt)));
    result.usage = embedded.usage;
    if (!embedded.ok) return { ...result, error: embedded.error };
    await writeEmbeddings(unembedded.map((a, i) => ({ id: a.id, vector: embedded.vectors[i] })));
    result.embedded = unembedded.length;
  }

  const anchorRows = await db
    .select({ storyId: stories.id, sector: stories.sector, vector: articles.embedding, title: articles.title })
    .from(stories)
    .innerJoin(articles, eq(articles.id, stories.canonicalArticleId))
    .where(and(gte(stories.lastUpdated, since), isNotNull(articles.embedding)));
  const anchors: StoryAnchor[] = anchorRows.flatMap((r) => (r.vector ? [{ storyId: r.storyId, sector: r.sector, vector: r.vector, title: r.title }] : []));

  // Oldest first, so the earliest report of an event becomes its canonical article.
  const pending = await db
    .select({ id: articles.id, sector: articles.sector, vector: articles.embedding, title: articles.title })
    .from(articles)
    .where(and(isNull(articles.storyId), isNotNull(articles.embedding), gte(articles.fetchedAt, since), scope))
    .orderBy(sql`coalesce(${articles.publishedAt}, ${articles.fetchedAt}) asc`);

  // Match in memory first (story ids for new stories are minted here so later articles in the same
  // run can join them), then write everything in a few bulk statements inside one transaction.
  const created = new Map<string, NewStory>();
  const joinedExisting = new Map<string, number>();
  const assignments: { id: string; storyId: string }[] = [];

  for (const article of pending) {
    if (!article.vector) continue;
    const match = matchStory({ vector: article.vector, sector: article.sector, title: article.title }, anchors);
    if (match) {
      const fresh = created.get(match.storyId);
      if (fresh) fresh.articleCount += 1;
      else joinedExisting.set(match.storyId, (joinedExisting.get(match.storyId) ?? 0) + 1);
      assignments.push({ id: article.id, storyId: match.storyId });
      result.joined += 1;
    } else {
      const storyId = randomUUID();
      created.set(storyId, { id: storyId, sector: article.sector, canonicalArticleId: article.id, articleCount: 1 });
      anchors.push({ storyId, sector: article.sector, vector: article.vector, title: article.title });
      assignments.push({ id: article.id, storyId });
      result.newStories += 1;
    }
  }

  if (assignments.length === 0) return result;

  await db.transaction(async (tx) => {
    for (const chunk of chunks([...created.values()])) {
      await tx.insert(stories).values(chunk.map((s) => ({ ...s, firstSeen: now, lastUpdated: now })));
    }
    for (const chunk of chunks(assignments)) {
      await tx.execute(sql`
        update ${articles} set story_id = v.story_id
        from jsonb_to_recordset(${JSON.stringify(chunk.map((a) => ({ id: a.id, story_id: a.storyId })))}::jsonb) as v(id uuid, story_id uuid)
        where ${articles.id} = v.id`);
    }
    for (const chunk of chunks([...joinedExisting.entries()].map(([id, n]) => ({ id, n })))) {
      await tx.execute(sql`
        update ${stories} set article_count = article_count + v.n, last_updated = ${now.toISOString()}::timestamptz
        from jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb) as v(id uuid, n int)
        where ${stories.id} = v.id`);
    }
  });

  return result;
}
