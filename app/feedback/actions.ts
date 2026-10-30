"use server";

import { redirect } from "next/navigation";
import { verifyFeedbackToken } from "@/lib/email-feedback";
import { recordFeedback } from "@/lib/feedback";

// Authority comes from the signed token alone (no session): it names the reader and
// the story, and recordFeedback re-checks that the story is in that reader's digest.
export async function confirmEmailFeedback(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const signal = String(formData.get("signal") ?? "");
  const link = token ? verifyFeedbackToken(token) : null;
  if (!link || (signal !== "up" && signal !== "down")) redirect("/feedback?error=invalid");

  const result = await recordFeedback(link.userId, link.digestItemId, signal);
  redirect(result.ok ? `/feedback?done=${signal}` : "/feedback?error=invalid");
}
