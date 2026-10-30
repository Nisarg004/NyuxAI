import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { digestItems, digests } from "@/lib/db/schema";
import { getInternalBaseUrl } from "@/lib/internal-api";
import { signLink, verifyLink } from "@/lib/signed-link";

const PURPOSE = "feedback";
// Long enough for an email that sits a while in an inbox; short enough that an old
// forwarded email stops being able to shape someone's brief.
const EXPIRES_IN_MS = 60 * 24 * 60 * 60 * 1000;

export type EmailSignal = "up" | "down";

// The token binds the reader and the story; the signal rides in the URL only to
// preselect a choice on the confirm page, where the reader can still pick the other.
export function feedbackPageUrl(userId: string, digestItemId: string, signal: EmailSignal): string {
  const token = signLink({ purpose: PURPOSE, userId, ref: digestItemId }, { expiresInMs: EXPIRES_IN_MS });
  return `${getInternalBaseUrl()}/feedback?t=${token}&s=${signal}`;
}

export function verifyFeedbackToken(token: string): { userId: string; digestItemId: string } | null {
  const link = verifyLink(token, PURPOSE);
  if (!link?.ref) return null;
  return { userId: link.userId, digestItemId: link.ref };
}

// What the confirm page shows, so the reader sees which story they're rating.
export async function feedbackStory(digestItemId: string, userId: string) {
  const [row] = await db
    .select({ headline: digestItems.headline, sector: digestItems.sector, digestId: digestItems.digestId })
    .from(digestItems)
    .innerJoin(digests, eq(digestItems.digestId, digests.id))
    .where(and(eq(digestItems.id, digestItemId), eq(digests.userId, userId)));
  return row ?? null;
}
