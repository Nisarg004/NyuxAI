// Pure rules for social post drafts: no database or model access, so they are unit-testable.

export const PLATFORMS = ["linkedin", "x"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const MAX_TAKE_LENGTH = 500;
export const MAX_SAMPLES = 30;
export const MAX_SAMPLE_LENGTH = 3000;
export const MAX_PASTE_LENGTH = 60_000;
const MIN_SAMPLE_LENGTH = 40;
export const X_CHAR_LIMIT = 280;
const DEFAULT_DAILY_LIMIT = 10;

export function dailyDraftLimit(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.POST_DAILY_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_DAILY_LIMIT;
}

/** Past posts are pasted into one box, separated by a line containing only dashes (---). */
export function parseSamples(raw: string): string[] {
  return raw
    .replace(/\r\n/g, "\n")
    .split(/^[ \t]*-{3,}[ \t]*$/m)
    .map((s) => s.trim().slice(0, MAX_SAMPLE_LENGTH))
    .filter((s) => s.length >= MIN_SAMPLE_LENGTH)
    .slice(0, MAX_SAMPLES);
}

export function platformRules(platform: Platform): string {
  return platform === "linkedin"
    ? "A LinkedIn post of 100-200 words. The first line must earn the click. Short paragraphs. At most 3 hashtags."
    : "One X (Twitter) post of at most 250 characters, so a link still fits. One idea. At most 1 hashtag.";
}

// Figures worth checking: money, percentages, and any number of two or more digits.
const FIGURE = /[$€£₹]\s?\d(?:[\d,.]*\d)?|\d(?:[\d,.]*\d)?\s?%|\d[\d,.]*\d/g;

const normalise = (figure: string) => figure.replace(/[$€£₹\s,%]/g, "");

/**
 * Figures in the post that appear in none of the source texts. A plain string check that backs
 * up the model's fact check, because an invented number is a costly mistake to publish.
 */
export function unsupportedFigures(post: string, sources: string[]): string[] {
  const known = new Set(sources.flatMap((s) => s.match(FIGURE) ?? []).map(normalise));
  const missing = (post.match(FIGURE) ?? []).filter((f) => !known.has(normalise(f)));
  return [...new Set(missing)];
}
