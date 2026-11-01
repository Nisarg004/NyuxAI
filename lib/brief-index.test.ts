import { test } from "node:test";
import assert from "node:assert/strict";
import { groupBriefsByDay, groupRowsByMonth } from "./brief-index";

const summary = (iso: string, id: string) => ({
  id, scheduledFor: new Date(iso), sentAt: new Date(iso), status: "sent", headlines: ["H"], itemCount: 1,
});

test("briefs group by month in the reader's zone, newest first", () => {
  // 31 Oct 20:00 UTC is already 1 Nov in Kolkata.
  const rows = groupBriefsByDay([summary("2026-10-31T20:00:00Z", "a"), summary("2026-10-30T02:00:00Z", "b")], "Asia/Kolkata");
  const months = groupRowsByMonth(rows, "Asia/Kolkata");
  assert.deepEqual(months.map((m) => m.label), ["November 2026", "October 2026"]);
  assert.equal(months[0].rows[0].latestId, "a");
  assert.equal(months[1].rows[0].dayLabel, "Fri 30");
});
