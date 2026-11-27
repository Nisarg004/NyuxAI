import { test, after } from "node:test";
import assert from "node:assert/strict";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { articles, sources, stories } from "@/lib/db/schema";
import { ZERO_USAGE } from "@/lib/llm";
import { indexRecentArticles } from "@/lib/story-index";

after(async () => {
  await db.$client.end();
});

// One-hot vectors: identical titles share a direction (similarity 1, merged outright), different
// titles are orthogonal (similarity 0, never merged).
const DIMS = 256;
const axisFor = new Map<string, number>();
function fakeVector(text: string): number[] {
  const key = text.split("\n")[0].replace(/ \(.*\)$/, "");
  if (!axisFor.has(key)) axisFor.set(key, 200 + axisFor.size);
  return Array.from({ length: DIMS }, (_, i) => (i === axisFor.get(key) ? 1 : 0));
}
const embed = async (texts: string[]) => ({ ok: true as const, vectors: texts.map(fakeVector), usage: ZERO_USAGE });

test("indexing embeds, clusters and counts in bulk, and joins later articles to existing stories", async () => {
  const tag = `story-index-test-${Date.now()}`;
  const [source] = await db.insert(sources).values({ sector: "Test", name: tag, rssUrl: `https://${tag}.invalid/rss` }).returning();
  const hourAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000);
  const mk = (n: string, title: string, publishedAt: Date) => ({
    sourceId: source.id, sector: "Test", title, url: `https://${tag}.invalid/${n}`, contentHash: `${tag}-${n}`, publishedAt,
  });
  try {
    const [a, b, c] = await db
      .insert(articles)
      .values([mk("a", "Port strike halts shipping", hourAgo(3)), mk("b", "Port strike halts shipping (update)", hourAgo(2)), mk("c", "Rate decision due", hourAgo(1))])
      .returning();

    const first = await indexRecentArticles(new Date(), { embed, sourceIds: [source.id] });
    assert.deepEqual({ embedded: first.embedded, newStories: first.newStories, joined: first.joined }, { embedded: 3, newStories: 2, joined: 1 });

    const rows = await db.select().from(articles).where(inArray(articles.id, [a.id, b.id, c.id]));
    const byId = new Map(rows.map((r) => [r.id, r]));
    assert.equal(byId.get(a.id)?.embedding?.length, DIMS, "embedding is written");
    assert.equal(byId.get(a.id)?.storyId, byId.get(b.id)?.storyId, "same event shares a story");
    assert.notEqual(byId.get(a.id)?.storyId, byId.get(c.id)?.storyId, "different event gets its own story");

    const [merged] = await db.select().from(stories).where(eq(stories.id, byId.get(a.id)!.storyId!));
    assert.equal(merged.articleCount, 2);
    assert.equal(merged.canonicalArticleId, a.id, "earliest report is canonical");

    const [d] = await db.insert(articles).values([mk("d", "Rate decision due (live)", new Date())]).returning();
    const second = await indexRecentArticles(new Date(), { embed, sourceIds: [source.id] });
    assert.deepEqual({ embedded: second.embedded, newStories: second.newStories, joined: second.joined }, { embedded: 1, newStories: 0, joined: 1 });

    const [dRow] = await db.select().from(articles).where(eq(articles.id, d.id));
    assert.equal(dRow.storyId, byId.get(c.id)?.storyId, "later article joins the existing story");
    const [rate] = await db.select().from(stories).where(eq(stories.id, dRow.storyId!));
    assert.equal(rate.articleCount, 2, "existing story's count is bumped");
  } finally {
    const ids = (await db.select({ storyId: articles.storyId }).from(articles).where(eq(articles.sourceId, source.id)))
      .flatMap((r) => (r.storyId ? [r.storyId] : []));
    await db.delete(articles).where(eq(articles.sourceId, source.id));
    if (ids.length > 0) await db.delete(stories).where(inArray(stories.id, ids));
    await db.delete(sources).where(eq(sources.id, source.id));
  }
});
