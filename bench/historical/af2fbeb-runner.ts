// Copied into a worktree of af2fbeb by scripts/bench-historical.sh. Imports resolve there, so this
// file is excluded from the main project's typecheck.
import { generateDigest } from "../lib/agents/pipeline";
import { db } from "../lib/db";
import { users } from "../lib/db/schema";
import { eq } from "drizzle-orm";
import { writeFileSync } from "node:fs";

type Strategy = "parallel" | "sequential";

function percentile(values: number[], p: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil((p / 100) * sorted.length) - 1];
}

async function main() {
  const [outPath, nArg] = process.argv.slice(2);
  const n = Number(nArg);
  const [user] = await db.select().from(users).where(eq(users.email, "bench@nyux.invalid"));

  const once = async (strategy: Strategy) => {
    process.env.BENCH_SECTOR_STRATEGY = strategy;
    const start = performance.now();
    const res = await generateDigest(user.id, { dryRun: true });
    const totalMs = Math.round(performance.now() - start);
    const finish = res.stageLog.filter((e) => e.event === "finish");
    return {
      strategy,
      totalMs,
      success: res.success,
      items: res.success ? res.items.length : 0,
      degradedStages: finish.filter((e) => e.status === "degraded").map((e) => e.stage),
      stages: finish.filter((e) => typeof e.durationMs === "number").map((e) => ({ stage: e.stage, sector: e.sector ?? null, durationMs: e.durationMs })),
    };
  };

  await once("parallel"); // discarded: fills the researcher's in-process text cache
  const runs = [];
  for (let round = 0; round < n; round++) {
    const order: Strategy[] = round % 2 === 0 ? ["parallel", "sequential"] : ["sequential", "parallel"];
    for (const s of order) {
      const r = await once(s);
      runs.push(r);
      console.log(`round ${round + 1}/${n} ${s}: ${r.totalMs}ms, ${r.items} items, degraded=[${r.degradedStages}]`);
    }
  }
  const summary = Object.fromEntries(
    (["parallel", "sequential"] as const).map((s) => {
      const ok = runs.filter((r) => r.strategy === s && r.success && r.degradedStages.length === 0).map((r) => r.totalMs);
      return [s, ok.length ? { n: ok.length, p50: percentile(ok, 50), p95: percentile(ok, 95), min: Math.min(...ok), max: Math.max(...ok), excluded: n - ok.length } : { n: 0, excluded: n }];
    }),
  );
  writeFileSync(outPath, `${JSON.stringify({ benchmark: "af2fbeb-reconstruction", measuredAt: new Date().toISOString(), modelFast: process.env.MODEL_FAST, modelWriter: process.env.MODEL_WRITER, n, summary, runs }, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
