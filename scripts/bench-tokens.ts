// Measures Curator input tokens (the API's own prompt_tokens) across candidate pools, whether the
// selected stories change, and total tokens of a warm role-tuned digest with the old vs current pool.
//
//   DATABASE_URL=postgresql://user@localhost:54329/<db> RESEND_API_KEY= npm run bench:tokens -- --n 10 --digest-n 10
import { inArray } from "drizzle-orm";
import { generateDigest } from "../lib/agents/pipeline";
import { LEGACY_CANDIDATE_LIMIT, profileQuery, selectCandidates, selectLegacyCandidates, type CandidateArticle } from "../lib/agents/candidates";
import { runCurator, type CuratorPromptOptions } from "../lib/agents/curator";
import { jaccard, stageTokens, summarize } from "../lib/bench/stats";
import { db } from "../lib/db";
import { articles } from "../lib/db/schema";
import { assertLocalOnly, BENCH_PROFILE, benchEnvironment, ensureBenchUser, flag, writeResult } from "./bench-common";

const PER_SECTOR_PICKS = 7; // what curateAndBrief asks for: 5 items + 2 to backfill rejections
const TOP_K = 5; // items a digest actually carries per sector

type Variant = { name: string; describe: string; pool: CandidateArticle[]; prompt: CuratorPromptOptions; runs: number };
type Pick = { articleId: string; sector: string; score: number };

async function main() {
  assertLocalOnly();
  const n = Number(flag("n", "10"));
  const digestN = Number(flag("digest-n", "10"));
  const userId = await ensureBenchUser();
  const { roleTitle, sectors, keywords } = BENCH_PROFILE;

  const legacyPool = await selectLegacyCandidates(sectors);
  const current = await selectCandidates({ sectors, queryText: profileQuery({ roleTitle, keywords, feedbackProfile: null }) });
  const dedupOnly = await selectCandidates({ sectors, perSectorPool: 100_000, limit: LEGACY_CANDIDATE_LIMIT });

  // Prompt tokens are fixed by the pool, so the middle variants only need a couple of runs.
  const variants: Variant[] = [
    { name: "legacy", describe: "newest 150, duplicates included, whole excerpts, old prompt", pool: legacyPool, prompt: { legacyPrompt: true, excerptChars: null }, runs: n },
    { name: "legacy_excerpt240", describe: "same pool as legacy, excerpts cut to 240 chars", pool: legacyPool, prompt: { legacyPrompt: true, excerptChars: 240 }, runs: 2 },
    { name: "dedup_only", describe: "one per story, up to 150 (no reader ranking), whole excerpts", pool: dedupOnly.candidates, prompt: { excerptChars: null }, runs: 2 },
    { name: "dedup_ranked_whole_excerpts", describe: "current pool (dedup + embedding rank, 16/sector), whole excerpts", pool: current.candidates, prompt: { excerptChars: null }, runs: 2 },
    { name: "current", describe: "current pool (dedup + embedding rank, 16/sector), excerpts cut to 240", pool: current.candidates, prompt: {}, runs: n },
  ];

  const allIds = [...new Set(variants.flatMap((v) => v.pool.map((c) => c.id)))];
  const storyRows = await db.select({ id: articles.id, storyId: articles.storyId }).from(articles).where(inArray(articles.id, allIds));
  const storyOf = new Map(storyRows.map((r) => [r.id, r.storyId ?? r.id]));

  const curatorResults: Record<string, { promptTokens: number[]; totalTokens: number[]; failures: string[]; picks: Pick[][] }> = {};
  for (const v of variants) {
    const out = (curatorResults[v.name] = { promptTokens: [] as number[], totalTokens: [] as number[], failures: [] as string[], picks: [] as Pick[][] });
    const known = new Set(v.pool.map((c) => c.id));
    for (let i = 0; i < v.runs; i++) {
      const res = await runCurator({ roleTitle, keywords, feedbackProfile: null, sectors, candidates: v.pool, perSector: PER_SECTOR_PICKS, ...v.prompt });
      if (res.degraded) {
        out.failures.push(res.error);
        console.log(`${v.name} ${i + 1}/${v.runs}: degraded: ${res.error}`);
        continue;
      }
      out.promptTokens.push(res.usage.promptTokens);
      out.totalTokens.push(res.usage.totalTokens);
      out.picks.push(res.data.selected.filter((s) => known.has(s.article_id)).map((s) => ({ articleId: s.article_id, sector: s.sector, score: s.score })));
      console.log(`${v.name} ${i + 1}/${v.runs}: prompt=${res.usage.promptTokens} total=${res.usage.totalTokens}`);
    }
  }

  // Stories, not articles: the legacy Curator may pick a different outlet's copy of the same event.
  const topStories = (picks: Pick[]) =>
    sectors.flatMap((sector) => [...new Set(picks.filter((p) => p.sector === sector).sort((a, b) => b.score - a.score).map((p) => storyOf.get(p.articleId) ?? p.articleId))].slice(0, TOP_K));
  const pairs = (a: Pick[][], b: Pick[][], same: boolean) =>
    a.flatMap((x, i) => b.flatMap((y, j) => (same && j <= i ? [] : [jaccard(topStories(x), topStories(y))])));
  const legacyTop = curatorResults.legacy.picks;
  const currentTop = curatorResults.current.picks;
  const round = (x: number) => Math.round(x * 1000) / 1000;
  const reachable = new Set(current.candidates.map((c) => storyOf.get(c.id) ?? c.id));
  const legacyReachable = legacyTop.flatMap((p) => topStories(p)).map((s) => reachable.has(s));
  const overlap = {
    topK: TOP_K,
    metric: "mean Jaccard of top-5-per-sector story sets over all run pairs",
    legacyVsCurrent: summarize(pairs(legacyTop, currentTop, false).map(round)),
    legacyVsLegacy_noiseFloor: summarize(pairs(legacyTop, legacyTop, true).map(round)),
    currentVsCurrent_noiseFloor: summarize(pairs(currentTop, currentTop, true).map(round)),
    shareOfLegacyTopStoriesPresentInCurrentPool: legacyReachable.length ? round(legacyReachable.filter(Boolean).length / legacyReachable.length) : null,
  };

  // --- Whole digest, through the real pipeline, with briefs left in the cache ---
  type DigestRun = { pool: string; totalTokens: number; curatorPrompt: number; briefTokens: number; items: number; wallMs: number; success: boolean };
  const digest = async (pool: "legacy" | "current"): Promise<DigestRun> => {
    if (pool === "legacy") process.env.BENCH_CURATOR_POOL = "legacy";
    else delete process.env.BENCH_CURATOR_POOL;
    const start = performance.now();
    const res = await generateDigest(userId, { dryRun: true });
    const stages = stageTokens(res.stageLog);
    const finish = res.stageLog.find((e) => e.stage === "pipeline" && e.event === "finish");
    return {
      pool,
      totalTokens: (finish?.usage as { totalTokens?: number } | undefined)?.totalTokens ?? 0,
      curatorPrompt: stages.curator?.promptTokens ?? 0,
      briefTokens: (stages.writer?.totalTokens ?? 0) + (stages.editor?.totalTokens ?? 0),
      items: res.success ? res.items.length : 0,
      wallMs: Math.round(performance.now() - start),
      success: res.success,
    };
  };
  const digestRuns: DigestRun[] = [];
  if (digestN > 0) {
    console.log("Warming the brief cache with both pools (discarded)...");
    for (let i = 0; i < 3; i++) {
      await digest("legacy");
      await digest("current");
    }
    for (let i = 0; i < digestN; i++) {
      for (const pool of i % 2 === 0 ? (["legacy", "current"] as const) : (["current", "legacy"] as const)) {
        const r = await digest(pool);
        digestRuns.push(r);
        console.log(`digest ${i + 1}/${digestN} ${pool}: total=${r.totalTokens} curatorPrompt=${r.curatorPrompt} briefs=${r.briefTokens} items=${r.items} ${r.wallMs}ms`);
      }
    }
  }
  const digestSummary = (pool: string) => {
    const ok = digestRuns.filter((r) => r.pool === pool && r.success);
    const warm = ok.filter((r) => r.briefTokens === 0);
    return { allRuns: summarize(ok.map((r) => r.totalTokens)), fullyCachedRuns: summarize(warm.map((r) => r.totalTokens)), excludingBriefWork: summarize(ok.map((r) => r.totalTokens - r.briefTokens)), wallMs: summarize(ok.map((r) => r.wallMs)) };
  };

  const curator = Object.fromEntries(
    variants.map((v) => {
      const r = curatorResults[v.name];
      return [v.name, { describe: v.describe, candidates: v.pool.length, candidatesPerSector: Object.fromEntries(sectors.map((s) => [s, v.pool.filter((c) => c.sector === s).length])), promptTokens: summarize(r.promptTokens), totalTokens: summarize(r.totalTokens), failures: r.failures.length }];
    }),
  );
  const summary = { curator, overlap, digest: { legacy: digestSummary("legacy"), current: digestSummary("current") }, pool: current.stats };

  const path = writeResult("tokens", { benchmark: "curator-and-digest-tokens", environment: benchEnvironment(), conditions: { n, digestN, profile: BENCH_PROFILE, perSectorPicks: PER_SECTOR_PICKS }, summary, digestRuns, picks: { legacy: legacyTop, current: currentTop } });
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Saved ${path}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
