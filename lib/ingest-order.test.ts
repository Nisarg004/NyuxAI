import { test } from "node:test";
import assert from "node:assert/strict";
import { ingestWaves } from "./ingest-order";

test("AI feeds form the first wave, everything else follows in order", () => {
  const waves = ingestWaves([{ sector: "Technology" }, { sector: "AI" }, { sector: "Finance" }]);
  assert.deepEqual(waves, [[{ sector: "AI" }], [{ sector: "Technology" }, { sector: "Finance" }]]);
});

test("empty waves are dropped", () => {
  assert.deepEqual(ingestWaves([{ sector: "Finance" }]), [[{ sector: "Finance" }]]);
  assert.deepEqual(ingestWaves([]), []);
});
