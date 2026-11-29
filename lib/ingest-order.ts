// Sectors whose feeds are ingested before all others. An article is deduplicated by title and
// feed domain, so whichever feed stores it first decides its sector. A publisher's AI feed and
// its general feed share a domain: ingesting the AI feed first keeps AI stories under "AI".
const PRIORITY_SECTORS: ReadonlySet<string> = new Set(["AI"]);

/** Splits sources into waves to ingest one after the other; empty waves are dropped. */
export function ingestWaves<T extends { sector: string }>(sources: T[]): T[][] {
  return [
    sources.filter((s) => PRIORITY_SECTORS.has(s.sector)),
    sources.filter((s) => !PRIORITY_SECTORS.has(s.sector)),
  ].filter((wave) => wave.length > 0);
}
