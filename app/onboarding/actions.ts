"use server";

import { headers } from "next/headers";
import { track } from "@vercel/analytics/server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { preferences, users } from "@/lib/db/schema";
import { computeNextRunAt, safeTimezone } from "@/lib/schedule";
import { isIpRateLimited, requestMagicLink } from "@/lib/auth/magic-link";
import { clientIp, hashIp } from "@/lib/client-ip";
import { SECTORS } from "@/lib/sectors";

export async function submitOnboarding(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const roleTitle = String(formData.get("roleTitle") ?? "").trim() || null;
  const sectors = formData.getAll("sectors").map(String).filter((s) => (SECTORS as readonly string[]).includes(s));
  const time = String(formData.get("time") ?? "07:30");
  const timezone = safeTimezone(String(formData.get("timezone") ?? "Asia/Kolkata"));

  // Back to the form with what they typed, never to an error page.
  const retry = (error: string) => {
    const params = new URLSearchParams({ error, email, name });
    if (roleTitle) params.set("role", roleTitle);
    if (sectors.length) params.set("sectors", sectors.join(","));
    return `/onboarding?${params.toString()}`;
  };

  if (!email || !name) redirect(retry("missing"));
  if (!email.includes("@")) redirect(retry("invalid"));

  // Checked before any row is written, so a sprayer can't fill the users table either.
  const ipHash = hashIp(clientIp(await headers()));
  if (await isIpRateLimited(ipHash)) redirect("/signin?error=rate");

  const [existing] = await db.select().from(users).where(eq(users.email, email));

  // Nothing here proves the submitter owns this email, so a verified account
  // is never touched: its owner gets a sign-in link and nothing else changes.
  // An account that was never verified can still be re-submitted (a retry by
  // the same person after an abandoned signup); it can't receive mail until
  // the link is clicked.
  if (!existing || !existing.emailVerifiedAt) {
    if (sectors.length === 0) redirect(retry("topics"));
    const user = existing ?? (await db.insert(users).values({ email, name, roleTitle }).returning())[0];
    if (existing) {
      await db.update(users).set({ name, roleTitle }).where(eq(users.id, user.id));
    }

    const [hour, minute] = time.split(":").map((n) => parseInt(n, 10));
    const deliveryHour = Number.isFinite(hour) ? hour : 7;
    const deliveryMinute = Number.isFinite(minute) ? minute : 30;
    const values = {
      userId: user.id,
      sectors,
      // Giving a role opts into the role-tuned brief; otherwise the shared sector edition.
      mode: roleTitle ? ("role" as const) : ("sectors" as const),
      deliveryHour,
      deliveryMinute,
      timezone,
      nextRunAt: computeNextRunAt(deliveryHour, deliveryMinute, timezone),
      isActive: true,
    };
    await db.insert(preferences).values(values).onConflictDoUpdate({ target: preferences.userId, set: values });
  }

  const outcome = await requestMagicLink(email, { requireAccount: false, ipHash });
  await track("signup_submitted", { role: Boolean(roleTitle), desks: sectors.length, outcome }).catch((error: unknown) =>
    console.error("[analytics] signup_submitted not recorded", error),
  );
  redirect(outcome === "rate_limited" ? "/signin?error=rate" : `/signin?sent=1&from=onboarding&email=${encodeURIComponent(email)}`);
}
