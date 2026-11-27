import assert from "node:assert/strict";
import { test } from "node:test";
import { jaccard, percentile, stageDurations, stageTokens, summarize } from "./stats";

test("percentile uses nearest rank, so p95 of ten runs is the slowest", () => {
  const ten = [10, 1, 9, 2, 8, 3, 7, 4, 6, 5];
  assert.equal(percentile(ten, 50), 5);
  assert.equal(percentile(ten, 95), 10);
  assert.throws(() => percentile([], 50));
});

test("summarize handles an empty list", () => {
  assert.equal(summarize([]).p50, null);
  assert.equal(summarize([4, 2]).mean, 3);
});

test("jaccard compares as sets", () => {
  assert.equal(jaccard(["a", "b"], ["b", "c"]), 1 / 3);
  assert.equal(jaccard([], []), 1);
});

test("stage totals count finish entries only and leave the pipeline's grand total out of tokens", () => {
  const log = [
    { stage: "writer", event: "start", durationMs: 999 },
    { stage: "writer", event: "finish", durationMs: 10, usage: { promptTokens: 5, totalTokens: 7 } },
    { stage: "writer", event: "finish", durationMs: 20, usage: { promptTokens: 1, totalTokens: 2 } },
    { stage: "pipeline", event: "finish", usage: { promptTokens: 6, totalTokens: 9 } },
  ];
  assert.deepEqual(stageDurations(log), { writer: 30 });
  assert.deepEqual(stageTokens(log), { writer: { promptTokens: 6, totalTokens: 9 } });
});
