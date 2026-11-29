"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUserId } from "@/lib/session";
import { MAX_PASTE_LENGTH, MAX_TAKE_LENGTH, PLATFORMS } from "@/lib/posts/rules";
import {
  createDraft,
  deleteWritingProfile,
  saveWritingProfile,
  type DraftResult,
  type SaveProfileResult,
} from "@/lib/posts/service";

// These actions spend model tokens, so each resolves the session itself and checks its input.

const draftInput = z.object({
  digestItemId: z.string().uuid(),
  platform: z.enum(PLATFORMS),
  take: z.string().max(MAX_TAKE_LENGTH),
});

const SIGNED_OUT = { ok: false as const, error: "Sign in again to continue." };

export async function draftPost(digestItemId: string, platform: string, take: string): Promise<DraftResult> {
  const userId = await getSessionUserId();
  if (!userId) return SIGNED_OUT;
  const input = draftInput.safeParse({ digestItemId, platform, take });
  if (!input.success) return { ok: false, error: "That request wasn’t valid." };
  return createDraft(userId, input.data.digestItemId, input.data.platform, input.data.take.trim());
}

export async function saveWritingStyle(posts: string): Promise<SaveProfileResult> {
  const userId = await getSessionUserId();
  if (!userId) return SIGNED_OUT;
  const input = z.string().max(MAX_PASTE_LENGTH).safeParse(posts);
  if (!input.success) return { ok: false, error: "That’s too much text. Paste fewer posts." };
  const result = await saveWritingProfile(userId, input.data);
  if (result.ok) revalidatePath("/dashboard");
  return result;
}

export async function removeWritingStyle(): Promise<{ ok: boolean }> {
  const userId = await getSessionUserId();
  if (!userId) return { ok: false };
  await deleteWritingProfile(userId);
  revalidatePath("/dashboard");
  return { ok: true };
}
