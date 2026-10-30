"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { preferences, users } from "@/lib/db/schema";
import { computeNextRunAt, safeDeliveryDays, safeTimezone } from "@/lib/schedule";
import { getSessionUserId } from "@/lib/session";
import { SECTORS } from "@/lib/sectors";

const DEPTHS = ["brief", "standard", "deep"] as const;
type Depth = (typeof DEPTHS)[number];

const MAX_KEYWORDS = 10;
const MAX_KEYWORD_LENGTH = 40;
const MAX_ROLE_LENGTH = 120;

// "AI chips, Fed rates,  ai chips" -> ["AI chips", "Fed rates"]: trimmed, deduped
// case-insensitively, capped so the Curator prompt stays small.
function parseKeywords(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const keyword = part.trim().replace(/\s+/g, " ").slice(0, MAX_KEYWORD_LENGTH);
    if (!keyword || seen.has(keyword.toLowerCase())) continue;
    seen.add(keyword.toLowerCase());
    out.push(keyword);
  }
  return out.slice(0, MAX_KEYWORDS);
}

export async function updatePreferences(formData: FormData) {
  const userId = await getSessionUserId();
  if (!userId) throw new Error("No session");

  const sectors = formData.getAll("sectors").map(String).filter((s) => (SECTORS as readonly string[]).includes(s));
  const time = String(formData.get("time") ?? "20:00");
  const timezone = safeTimezone(String(formData.get("timezone") ?? "Asia/Kolkata"));
  const deliveryDays = safeDeliveryDays(String(formData.get("deliveryDays") ?? ""));
  const depthInput = String(formData.get("depth") ?? "");
  const depth: Depth = (DEPTHS as readonly string[]).includes(depthInput) ? (depthInput as Depth) : "standard";
  const roleTitle = String(formData.get("roleTitle") ?? "").trim().slice(0, MAX_ROLE_LENGTH) || null;
  const keywords = parseKeywords(String(formData.get("keywords") ?? ""));

  if (sectors.length === 0) throw new Error("Choose at least one sector");

  const [hour, minute] = time.split(":").map((n) => parseInt(n, 10));
  const deliveryHour = Number.isFinite(hour) ? hour : 20;
  const deliveryMinute = Number.isFinite(minute) ? minute : 0;
  const nextRunAt = computeNextRunAt(deliveryHour, deliveryMinute, timezone, new Date(), deliveryDays);

  await db.transaction(async (tx) => {
    await tx.update(users).set({ roleTitle }).where(eq(users.id, userId));
    await tx
      .update(preferences)
      // A role opts into the role-tuned brief; without one the reader gets the shared
      // sector edition (same rule as onboarding). Pausing has its own control, so
      // saving leaves is_active alone.
      .set({
        sectors,
        deliveryHour,
        deliveryMinute,
        timezone,
        deliveryDays,
        depth,
        keywords,
        mode: roleTitle ? "role" : "sectors",
        nextRunAt,
      })
      .where(eq(preferences.userId, userId));
  });

  revalidatePath("/dashboard");
}

// Pause stops the dispatcher picking the reader up (it only reads active rows).
// Resume is an explicit, signed-in choice to receive briefs, so it also restores a
// reader who unsubscribed by email. The next slot is recomputed from now, so a long
// pause never replays missed days. A bounced/complained address stays suppressed
// (users.email_status), which this doesn't touch.
export async function setPaused(paused: boolean) {
  const userId = await getSessionUserId();
  if (!userId) throw new Error("No session");

  if (paused) {
    await db.update(preferences).set({ isActive: false }).where(eq(preferences.userId, userId));
  } else {
    const [prefs] = await db.select().from(preferences).where(eq(preferences.userId, userId));
    if (!prefs) throw new Error("No preferences");
    const nextRunAt = computeNextRunAt(
      prefs.deliveryHour,
      prefs.deliveryMinute,
      prefs.timezone,
      new Date(),
      prefs.deliveryDays,
    );
    await db.update(preferences).set({ isActive: true, nextRunAt }).where(eq(preferences.userId, userId));
  }

  revalidatePath("/dashboard");
}
