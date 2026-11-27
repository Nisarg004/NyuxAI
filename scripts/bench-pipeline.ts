// Wall-clock benchmark of the role-mode pipeline (dry run), sequential vs parallel sectors.
//
//   DATABASE_URL=postgresql://user@localhost:54329/<db> RESEND_API_KEY= npm run bench:pipeline -- --n 10
//
// Strategies are interleaved (ABBA) in one process, against one frozen article pool, so model and
// network drift fall on both. Before every measured run the brief cache is cleared, because a warm
// run makes no Writer/Editor calls and so has nothing to parallelise. Fetched full text stays
// cached after one discarded priming run, keeping r.jina.ai out of the comparison where possible.
import { sql } from "drizzle-orm";
import { generateDigest } from "../lib/agents/pipeline";
import { db } from "../lib/db";
import { articleBriefs } from "../lib/db/schema";
import { stageDurations, stageTokens, summarize } from "../lib/bench/stats";
import { assertLocalOnly, BENCH_PROFILE, benchEnvironment, ensureBenchUser, flag, writeResult } from "./bench-common";

type Strategy = "parallel" | "sequential";

const CONCURRENCY: Record<Strategy, string> = { parallel: "6", sequential: "1" };

async function runOnce(userId: string, strategy: Strategy, clearCache: boolean) {
  process.env.PIPELINE_SECTOR_CONCURRENCY = CONCURRENCY[strategy];
  if (clearCache) await db.delete(articleBriefs).where(sql`true`);
  const start = performance.now();
  const result = await generateDigest(userId, { dryRun: true });
  const totalMs = Math.round(performance.now() - start);
  const researcher = result.stageLog.find((e) => e.stage === "researcher" && e.event === "finish");
  const curator = result.stageLog.find((e) => e.stage === "curator" && e.event === "finish");
  return {
    strategy,
    success: result.success,
    error: result.success ? null : result.error,
    totalMs,
    stageDurationsMs: stageDurations(result.stageLog),
    stageTokens: stageTokens(result.stageLog),
    selected: curator?.selectedCount ?? null,
    researchDeep: researcher?.deep ?? null,
    researchShallow: researcher?.shallow ?? null,
    items: result.success ? result.items.length : 0,
    degradedStages: result.stageLog.filter((e) => e.status === "degraded").map((e) => e.stage),
  };
}

async function main() {
  assertLocalOnly();
  const n = Number(flag("n", "10"));
  const strategies = flag("strategy", "both") === "both" ? (["parallel", "sequential"] as const) : ([flag("strategy", "both")] as Strategy[]);
  const userId = await ensureBenchUser();

  console.log("Priming full text (discarded run)...");
  await runOnce(userId, "parallel", true);

  const runs: Awaited<ReturnType<typeof runOnce>>[] = [];
  for (let round = 0; round < n; round++) {
    const order = round % 2 === 0 ? strategies : [...strategies].reverse();
    for (const strategy of order) {
      const run = await runOnce(userId, strategy, true);
      runs.push(run);
      console.log(`round ${round + 1}/${n} ${strategy}: ${run.totalMs}ms, ${run.items} items, success=${run.success}, degraded=[${run.degradedStages}]`);
    }
  }

  const clean = (s: string) => runs.filter((r) => r.strategy === s && r.success && r.degradedStages.length === 0);
  const summary = Object.fromEntries(
    strategies.map((s) => {
      const ok = clean(s);
      const stages = [...new Set(ok.flatMap((r) => Object.keys(r.stageDurationsMs)))];
      return [
        s,
        {
          totalMs: summarize(ok.map((r) => r.totalMs)),
          excludedRuns: runs.filter((r) => r.strategy === s).length - ok.length,
          stageDurationsMs: Object.fromEntries(stages.map((st) => [st, summarize(ok.map((r) => r.stageDurationsMs[st] ?? 0))])),
          items: summarize(ok.map((r) => r.items)),
        },
      ];
    }),
  );

  const path = writeResult("pipeline", {
    benchmark: "pipeline-wall-clock",
    environment: benchEnvironment(),
    conditions: {
      n,
      profile: BENCH_PROFILE,
      briefCache: "cleared before every measured run",
      order: "ABBA interleaved",
      note: "writer and editor durationMs share one per-sector span in the stage log, and stage totals sum overlapping sectors.",
    },
    summary,
    runs,
  });
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Saved ${path}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
