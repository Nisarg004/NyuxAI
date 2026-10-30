import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { db } from "@/lib/db";
import { feedbackPageUrl, verifyFeedbackToken } from "./email-feedback";
import { signLink } from "./signed-link";

beforeEach(() => {
  process.env.CRON_SECRET = "test-secret";
});

// Importing the module opens the pool; close it so node --test can exit.
after(() => db.$client.end());

test("a feedback link names the reader and the story, and the signal only preselects", () => {
  const url = new URL(feedbackPageUrl("u1", "item-1", "down"));
  assert.equal(url.pathname, "/feedback");
  assert.equal(url.searchParams.get("s"), "down");
  assert.deepEqual(verifyFeedbackToken(url.searchParams.get("t") ?? ""), { userId: "u1", digestItemId: "item-1" });
});

test("tokens for other purposes, or with no story, are refused", () => {
  assert.equal(verifyFeedbackToken(signLink({ purpose: "unsubscribe", userId: "u1", ref: "item-1" })), null);
  assert.equal(verifyFeedbackToken(signLink({ purpose: "feedback", userId: "u1" })), null);
  assert.equal(verifyFeedbackToken("garbage"), null);
});

test("feedback links expire", () => {
  const token = signLink({ purpose: "feedback", userId: "u1", ref: "item-1" }, { expiresInMs: 1, now: 0 });
  assert.equal(verifyFeedbackToken(token), null);
});
