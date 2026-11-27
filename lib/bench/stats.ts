// Small statistics helpers for the benchmark scripts.

// Nearest-rank percentile: always a value that was really measured. With N=10, p95 is the slowest run.
export function percentile(values: number[], p: number): number {
  if (values.length === 0) throw new Error("percentile of an empty list");
  if (p <= 0 || p > 100) throw new Error(`percentile out of range: ${p}`);
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil((p / 100) * sorted.length) - 1];
}

export function summarize(values: number[]) {
  if (values.length === 0) return { n: 0, min: null, p50: null, p95: null, max: null, mean: null };
  return {
    n: values.length,
    min: Math.min(...values),
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    max: Math.max(...values),
    mean: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100,
  };
}

// |a ∩ b| / |a ∪ b|; two empty sets count as identical.
export function jaccard<T>(a: Iterable<T>, b: Iterable<T>): number {
  const left = new Set(a);
  const right = new Set(b);
  const shared = [...left].filter((x) => right.has(x)).length;
  const union = left.size + right.size - shared;
  return union === 0 ? 1 : shared / union;
}

// Sums durationMs of each stage's finish entries. Sectors overlap when they run in parallel, so
// a stage's total can exceed the run's wall-clock time.
export function stageDurations(stageLog: Record<string, unknown>[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const entry of stageLog) {
    if (entry.event !== "finish" || typeof entry.stage !== "string" || typeof entry.durationMs !== "number") continue;
    totals[entry.stage] = (totals[entry.stage] ?? 0) + entry.durationMs;
  }
  return totals;
}

export function stageTokens(stageLog: Record<string, unknown>[]): Record<string, { promptTokens: number; totalTokens: number }> {
  const totals: Record<string, { promptTokens: number; totalTokens: number }> = {};
  for (const entry of stageLog) {
    const usage = entry.usage as { promptTokens?: number; totalTokens?: number } | undefined;
    if (entry.event !== "finish" || typeof entry.stage !== "string" || entry.stage === "pipeline" || !usage) continue;
    const t = (totals[entry.stage] ??= { promptTokens: 0, totalTokens: 0 });
    t.promptTokens += usage.promptTokens ?? 0;
    t.totalTokens += usage.totalTokens ?? 0;
  }
  return totals;
}
