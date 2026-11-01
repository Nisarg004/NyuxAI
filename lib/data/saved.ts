import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { digestItems, digests, feedback } from "@/lib/db/schema";
import { getItemTrust } from "./item-trust";

export type SavedStory = {
  id: string;
  digestId: string;
  sector: string;
  headline: string;
  summary: string;
  whyItMatters: string;
  sourceUrl: string;
  sourceName: string | null;
  briefDate: Date;
  savedAt: Date;
};

const MAX_SAVED = 200;

/**
 * Stories whose most recent signal from this reader is "save". Up, down and save are
 * one choice per story in the UI (the latest wins, as in getDigestDetail), so a story
 * saved and later thumbed up is no longer saved. Newest save first.
 */
export async function getSavedStories(userId: string): Promise<SavedStory[]> {
  const signals = await db
    .select({ digestItemId: feedback.digestItemId, signal: feedback.signal, createdAt: feedback.createdAt })
    .from(feedback)
    .where(eq(feedback.userId, userId))
    .orderBy(desc(feedback.createdAt));

  const latest = new Map<string, { signal: string; createdAt: Date }>();
  for (const row of signals) {
    if (!latest.has(row.digestItemId)) latest.set(row.digestItemId, row);
  }
  const saved = [...latest.entries()].filter(([, s]) => s.signal === "save").slice(0, MAX_SAVED);
  if (saved.length === 0) return [];

  const rows = await db
    .select({
      id: digestItems.id,
      digestId: digestItems.digestId,
      sector: digestItems.sector,
      headline: digestItems.headline,
      summary: digestItems.summary,
      whyItMatters: digestItems.whyItMatters,
      sourceUrl: digestItems.sourceUrl,
      briefDate: digests.scheduledFor,
    })
    .from(digestItems)
    .innerJoin(digests, eq(digestItems.digestId, digests.id))
    .where(inArray(digestItems.id, saved.map(([id]) => id)));

  const byId = new Map(rows.map((r) => [r.id, r]));
  const trust = await getItemTrust(rows.map((r) => r.id));
  return saved.flatMap(([id, s]) => {
    const row = byId.get(id);
    return row ? [{ ...row, sourceName: trust.get(id)?.sourceName ?? null, savedAt: s.createdAt }] : [];
  });
}
