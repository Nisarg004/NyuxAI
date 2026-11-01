import { test, after } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { digestItems, digests, feedback, users } from "@/lib/db/schema";
import { removeSave } from "./feedback";
import { getSavedStories } from "./data/saved";

const emails = [`unsave-${Date.now()}@example.test`, `unsave-other-${Date.now()}@example.test`];

after(async () => {
  for (const email of emails) await db.delete(users).where(eq(users.email, email));
  await db.$client.end();
});

test("unsave removes only this reader's save and restores the earlier thumb", async () => {
  const [reader, other] = await db
    .insert(users)
    .values(emails.map((email) => ({ email, name: "Test" })))
    .returning({ id: users.id });
  const [digest] = await db
    .insert(digests)
    .values({ userId: reader.id, scheduledFor: new Date(), status: "sent" })
    .returning({ id: digests.id });
  const [item] = await db
    .insert(digestItems)
    .values({ digestId: digest.id, sector: "Finance", headline: "H", summary: "S", whyItMatters: "W", sourceUrl: "https://example.test/a", rank: 1 })
    .returning({ id: digestItems.id });

  await db.insert(feedback).values([
    { userId: reader.id, digestItemId: item.id, signal: "up", createdAt: new Date(Date.now() - 1000) },
    { userId: reader.id, digestItemId: item.id, signal: "save" },
    { userId: other.id, digestItemId: item.id, signal: "save" },
  ]);
  assert.equal((await getSavedStories(reader.id)).length, 1);

  await removeSave(reader.id, item.id);

  assert.equal((await getSavedStories(reader.id)).length, 0);
  const left = await db.select({ userId: feedback.userId, signal: feedback.signal }).from(feedback).where(eq(feedback.digestItemId, item.id));
  assert.deepEqual(left.filter((r) => r.userId === reader.id).map((r) => r.signal), ["up"]);
  assert.deepEqual(left.filter((r) => r.userId === other.id).map((r) => r.signal), ["save"]);
});
