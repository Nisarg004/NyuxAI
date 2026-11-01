import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { digestItems, digests, feedback } from "@/lib/db/schema";
import { countSignalsSinceProfileUpdate, regenerateFeedbackProfile } from "@/lib/agents/feedback-profile";

export type FeedbackSignal = "up" | "down" | "save";

export const FEEDBACK_SIGNALS: readonly FeedbackSignal[] = ["up", "down", "save"];

export function isFeedbackSignal(value: unknown): value is FeedbackSignal {
  return typeof value === "string" && (FEEDBACK_SIGNALS as readonly string[]).includes(value);
}

export type RecordFeedbackResult = { ok: true; id: string } | { ok: false; error: "unknown_item" };

/**
 * The one place a signal is recorded, for the in-app buttons (via /api/feedback)
 * and for the emailed links. Refuses items from another reader's digest, then
 * refreshes the reading profile every 3 signals. A profile failure is logged and
 * never fails the recorded signal.
 */
export async function recordFeedback(
  userId: string,
  digestItemId: string,
  signal: FeedbackSignal,
): Promise<RecordFeedbackResult> {
  const [item] = await db
    .select({ id: digestItems.id })
    .from(digestItems)
    .innerJoin(digests, eq(digestItems.digestId, digests.id))
    .where(and(eq(digestItems.id, digestItemId), eq(digests.userId, userId)));
  if (!item) return { ok: false, error: "unknown_item" };

  const [row] = await db.insert(feedback).values({ userId, digestItemId, signal }).returning({ id: feedback.id });

  try {
    const sinceCount = await countSignalsSinceProfileUpdate(userId);
    if (sinceCount >= 3) {
      await regenerateFeedbackProfile(userId);
    }
  } catch (err) {
    console.error(`[feedback] profile regeneration failed for userId=${userId}, feedbackId=${row.id}:`, err);
  }

  return { ok: true, id: row.id };
}

/** Removes this reader's saves on a story, so any earlier thumb becomes the latest signal again. */
export async function removeSave(userId: string, digestItemId: string): Promise<void> {
  await db
    .delete(feedback)
    .where(and(eq(feedback.userId, userId), eq(feedback.digestItemId, digestItemId), eq(feedback.signal, "save")));
}
