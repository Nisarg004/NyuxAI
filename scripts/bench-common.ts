import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { db } from "../lib/db";
import { isLocalDatabaseUrl } from "../lib/db/local-guard";
import { preferences, users } from "../lib/db/schema";

// Benchmarks clear caches and spend tokens, so unlike the other scripts there is no override:
// they only ever run against a local database with email disabled.
export function assertLocalOnly(): void {
  if (!isLocalDatabaseUrl(process.env.DATABASE_URL ?? "")) throw new Error("Benchmarks refuse a non-local DATABASE_URL.");
  if (process.env.RESEND_API_KEY) throw new Error("Benchmarks refuse a set RESEND_API_KEY. Run with RESEND_API_KEY= (empty).");
}

export function flag(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

export const BENCH_PROFILE = {
  name: "Bench Reader",
  roleTitle: "Product manager at an Indian fintech startup",
  sectors: ["Technology", "Finance", "Business"],
  keywords: ["payments", "AI", "RBI"],
};

// A fixed role-mode reader. Never verified and never active, so the dispatcher can't pick it up.
export async function ensureBenchUser(): Promise<string> {
  const email = "bench@nyux.invalid";
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  const id = existing?.id ?? (await db.insert(users).values({ email, name: BENCH_PROFILE.name, roleTitle: BENCH_PROFILE.roleTitle }).returning({ id: users.id }))[0].id;
  await db
    .insert(preferences)
    .values({ userId: id, sectors: BENCH_PROFILE.sectors, keywords: BENCH_PROFILE.keywords, deliveryHour: 8, deliveryMinute: 0, mode: "role", depth: "standard", isActive: false })
    .onConflictDoUpdate({ target: preferences.userId, set: { sectors: BENCH_PROFILE.sectors, keywords: BENCH_PROFILE.keywords, mode: "role", depth: "standard", isActive: false, feedbackProfile: null } });
  return id;
}

export function benchEnvironment() {
  const git = (cmd: string) => execSync(`git ${cmd}`, { encoding: "utf8" }).trim();
  return {
    measuredAt: new Date().toISOString(),
    gitCommit: git("rev-parse HEAD"),
    gitDirty: git("status --porcelain") !== "",
    modelFast: process.env.MODEL_FAST,
    modelWriter: process.env.MODEL_WRITER,
    modelEmbedding: process.env.MODEL_EMBEDDING || "text-embedding-3-small",
    node: process.version,
    database: "local Postgres, fresh ingest of live RSS feeds",
  };
}

export function writeResult(name: string, payload: unknown): string {
  const dir = join("bench", "results");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = join(dir, `${stamp}-${name}.json`);
  writeFileSync(path, `${JSON.stringify(payload, null, 2)}\n`);
  return path;
}
