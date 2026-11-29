import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "../db";
import { articleBriefs, articles, digestItems, digests, postDrafts, runs, users, writingProfiles } from "../db/schema";
import { runPostCheck, runPostWriter, runStyleGuide, unsupportedFrom, type StoryFacts } from "../agents/post-writer";
import { dailyDraftLimit, parseSamples, unsupportedFigures, type Platform } from "./rules";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SOURCE_TEXT = 4000;
const MAX_EXAMPLES = 4;
const STYLE_COOLDOWN_MS = 60 * 1000;

export type DraftResult =
  | { ok: true; post: string; unsupportedClaims: string[]; checked: boolean; usedVoice: boolean; remaining: number }
  | { ok: false; error: string };

export type SaveProfileResult = { ok: true; count: number; styleGuide: string | null } | { ok: false; error: string };

/** The story, only if it sits in one of this reader's own briefs. */
async function loadStory(userId: string, digestItemId: string): Promise<StoryFacts | null> {
  const [row] = await db
    .select({
      headline: digestItems.headline,
      summary: digestItems.summary,
      whyItMatters: digestItems.whyItMatters,
      keyFacts: articleBriefs.keyFacts,
      fullText: articles.fullText,
      excerpt: articles.excerpt,
    })
    .from(digestItems)
    .innerJoin(digests, eq(digestItems.digestId, digests.id))
    .leftJoin(articles, eq(digestItems.articleId, articles.id))
    .leftJoin(articleBriefs, eq(digestItems.articleId, articleBriefs.articleId))
    .where(and(eq(digestItems.id, digestItemId), eq(digests.userId, userId)));
  if (!row) return null;
  return {
    headline: row.headline,
    summary: row.summary,
    whyItMatters: row.whyItMatters,
    keyFacts: row.keyFacts ?? [],
    sourceText: (row.fullText ?? row.excerpt ?? "").slice(0, MAX_SOURCE_TEXT),
  };
}

/**
 * Claims one draft slot in the trailing 24h, or returns null at the cap. The per-user advisory
 * lock makes count-then-insert safe when the same reader sends several requests at once.
 */
async function reserveDraft(userId: string, digestItemId: string, platform: Platform) {
  const limit = dailyDraftLimit();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`post-draft:${userId}`}))`);
    const [{ used }] = await tx
      .select({ used: sql<number>`count(*)::int` })
      .from(postDrafts)
      .where(and(eq(postDrafts.userId, userId), gt(postDrafts.createdAt, new Date(Date.now() - DAY_MS))));
    if (used >= limit) return null;
    const [row] = await tx.insert(postDrafts).values({ userId, digestItemId, platform }).returning({ id: postDrafts.id });
    return { id: row.id, remaining: limit - used - 1 };
  });
}

export async function getWritingProfile(userId: string) {
  const [row] = await db.select().from(writingProfiles).where(eq(writingProfiles.userId, userId));
  return row ?? null;
}

/** One `runs` row per drafting run, so token cost and failures show on /runs. */
async function logRun(userId: string, startedAt: Date, tokens: number, error: string | null) {
  await db.insert(runs).values({
    kind: "post",
    userId,
    startedAt,
    finishedAt: new Date(),
    status: error ? "failed" : "completed",
    stageLog: [{ stage: "post_draft", event: "finish", at: new Date().toISOString(), totalTokens: tokens }],
    tokenCost: String(tokens),
    error,
  });
}

export async function createDraft(userId: string, digestItemId: string, platform: Platform, take: string): Promise<DraftResult> {
  const facts = await loadStory(userId, digestItemId);
  if (!facts) return { ok: false, error: "That story isn’t in your briefs." };

  const slot = await reserveDraft(userId, digestItemId, platform);
  if (!slot) {
    return { ok: false, error: `You’ve used all ${dailyDraftLimit()} drafts for the last 24 hours. Try again later.` };
  }

  const startedAt = new Date();
  const [user] = await db.select({ roleTitle: users.roleTitle }).from(users).where(eq(users.id, userId));
  const profile = await getWritingProfile(userId);

  const written = await runPostWriter({
    platform,
    facts,
    take,
    roleTitle: user?.roleTitle ?? null,
    styleGuide: profile?.styleGuide ?? null,
    examples: profile?.samples.slice(0, MAX_EXAMPLES) ?? [],
  });
  if (written.degraded) {
    console.error("[posts] writer failed", written.error);
    await db.update(postDrafts).set({ tokenCost: written.usage.totalTokens }).where(eq(postDrafts.id, slot.id));
    await logRun(userId, startedAt, written.usage.totalTokens, written.error);
    return { ok: false, error: "The draft couldn’t be written. Try again in a moment." };
  }

  const post = written.data.post.trim();
  const checked = await runPostCheck(post, facts, take);
  if (checked.degraded) console.error("[posts] fact check failed", checked.error);

  const sourceTexts = [facts.headline, facts.summary, facts.whyItMatters, ...facts.keyFacts, facts.sourceText, take];
  const unsupportedClaims = [
    ...unsupportedFigures(post, sourceTexts).map((f) => `The figure “${f}” isn’t in the story or your take.`),
    ...(checked.degraded ? [] : unsupportedFrom(checked.data)),
  ];

  const tokenCost = written.usage.totalTokens + checked.usage.totalTokens;
  await db.update(postDrafts).set({ content: post, unsupportedClaims, tokenCost }).where(eq(postDrafts.id, slot.id));
  await logRun(userId, startedAt, tokenCost, checked.degraded ? `Fact check failed: ${checked.error}` : null);

  return {
    ok: true,
    post,
    unsupportedClaims,
    checked: !checked.degraded,
    usedVoice: profile !== null,
    remaining: slot.remaining,
  };
}

export async function saveWritingProfile(userId: string, raw: string): Promise<SaveProfileResult> {
  const samples = parseSamples(raw);
  if (samples.length === 0) return { ok: false, error: "Paste at least one post of 40 characters or more." };

  // Each save costs a model call, so saves are spaced out.
  const existing = await getWritingProfile(userId);
  if (existing && Date.now() - existing.updatedAt.getTime() < STYLE_COOLDOWN_MS) {
    return { ok: false, error: "You just saved. Wait a minute before saving again." };
  }

  const guide = await runStyleGuide(samples);
  if (guide.degraded) console.error("[posts] style guide failed", guide.error);
  const styleGuide = guide.degraded ? null : guide.data.style_guide;

  const values = { samples, styleGuide, updatedAt: new Date() };
  await db
    .insert(writingProfiles)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: writingProfiles.userId, set: values });
  return { ok: true, count: samples.length, styleGuide };
}

export async function deleteWritingProfile(userId: string): Promise<void> {
  await db.delete(writingProfiles).where(eq(writingProfiles.userId, userId));
}
