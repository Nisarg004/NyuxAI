import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyDraftLimit, parseSamples, unsupportedFigures } from "./rules";

const long = (label: string) => `${label}: this is a past post that is long enough to count as a sample.`;

test("splits pasted posts on dash lines and drops fragments", () => {
  assert.deepEqual(parseSamples(`${long("one")}\r\n---\r\nshort\r\n  ----  \r\n${long("two")}`), [long("one"), long("two")]);
  assert.deepEqual(parseSamples(""), []);
});

test("dashes inside a line do not split a post", () => {
  const post = "A post that uses --- in the middle of a sentence and keeps going.";
  assert.deepEqual(parseSamples(post), [post]);
});

test("flags figures that no source mentions", () => {
  assert.deepEqual(unsupportedFigures("They raised $750 million, a 40% jump.", ["The company raised $750 million."]), ["40%"]);
});

test("accepts supported figures regardless of separators and symbols", () => {
  assert.deepEqual(unsupportedFigures("24,000 jobs and 12% growth.", ["About 24000 jobs; growth of 12 %."]), []);
});

test("ignores single digits such as list numbering", () => {
  assert.deepEqual(unsupportedFigures("1. First\n2. Second\n3 things I learned", ["no numbers"]), []);
});

test("daily limit falls back when unset or invalid", () => {
  assert.equal(dailyDraftLimit({}), 10);
  assert.equal(dailyDraftLimit({ POST_DAILY_LIMIT: "-1" }), 10);
  assert.equal(dailyDraftLimit({ POST_DAILY_LIMIT: "3" }), 3);
});
