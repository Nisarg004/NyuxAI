import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { articleBriefs, articles, digestItems, sources } from "@/lib/db/schema";

export type ItemTrust = { sourceName: string | null; checked: boolean };

/**
 * The source's name and whether the Editor verified this story's shared brief. A story
 * only reads "checked" when a verified brief row exists, so older items without one stay quiet.
 */
export async function getItemTrust(itemIds: string[]): Promise<Map<string, ItemTrust>> {
  if (itemIds.length === 0) return new Map();
  const rows = await db
    .select({ id: digestItems.id, sourceName: sources.name, verified: articleBriefs.verified })
    .from(digestItems)
    .leftJoin(articles, eq(digestItems.articleId, articles.id))
    .leftJoin(sources, eq(articles.sourceId, sources.id))
    .leftJoin(articleBriefs, eq(articleBriefs.articleId, digestItems.articleId))
    .where(inArray(digestItems.id, itemIds));
  return new Map(rows.map((r) => [r.id, { sourceName: r.sourceName, checked: r.verified === true }]));
}
