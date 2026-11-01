import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { groupBriefsByDay, groupRowsByMonth } from "@/lib/brief-index";
import type { DigestSummary } from "@/lib/data/digests";

function runStatusLabel(status: string): string | null {
  if (status === "failed") return "Didn\u2019t finish";
  if (status === "generating") return "Being written";
  return null;
}

/** Past briefs by month: the day, its lead headline and how many stories it holds. */
export function DigestList({ summaries, timezone }: { summaries: DigestSummary[]; timezone: string }) {
  const months = groupRowsByMonth(groupBriefsByDay(summaries, timezone), timezone);

  return (
    <div className="space-y-8">
      {months.map((month) => (
        <section key={month.key} aria-labelledby={`month-${month.key}`}>
          <h2 id={`month-${month.key}`} className="px-1 font-display text-lg font-semibold text-star">
            {month.label}
          </h2>
          <ul className="panel mt-3 divide-y divide-line p-1 sm:p-2">
            {month.rows.map((row) => {
              const statusLabel = runStatusLabel(row.status);
              const more = row.itemCount - 1;
              return (
                <li key={row.key}>
                  <Link
                    href={`/archive/${row.latestId}`}
                    className="group flex min-h-11 items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-night/60 sm:gap-4 sm:px-4"
                  >
                    <span className="tabular w-14 shrink-0 text-sm font-medium text-star">{row.dayLabel}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-sm text-star">
                        {row.headlines[0] ?? "No stories in this brief"}
                      </span>
                      <span className="tabular mt-0.5 block text-sm text-haze">
                        {row.itemCount === 0 ? "" : more > 0 ? `and ${more} more ${more === 1 ? "story" : "stories"}` : "1 story"}
                        {statusLabel ? <span className={row.status === "failed" ? "text-alarm" : "text-aurora"}> {statusLabel}</span> : null}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-haze transition-transform group-hover:translate-x-0.5 group-hover:text-star"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
