import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getDigestSummaries } from "@/lib/data/digests";
import { Nav } from "@/components/nav";
import { DigestList } from "@/components/archive/digest-list";
import { Button } from "@/components/ui/button";

const PAGE_SIZE = 20;

const pageLink =
  "inline-flex min-h-11 items-center gap-1 rounded-full border border-line px-4 text-sm text-star transition-colors hover:border-haze hover:bg-night-2";

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { user, preferences } = await requireUser();
  const requested = parseInt((await searchParams).page ?? "1", 10);
  const page = Number.isFinite(requested) && requested > 0 ? requested : 1;

  // Pages count briefs, not days, so a day with several runs can straddle two pages.
  // One extra row tells us whether an older page exists without a count query.
  const rows = await getDigestSummaries(user.id, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE);
  const hasOlder = rows.length > PAGE_SIZE;
  const summaries = rows.slice(0, PAGE_SIZE);
  const href = (p: number) => (p === 1 ? "/archive" : `/archive?page=${p}`);

  return (
    <div className="horizon flex min-h-screen flex-1 flex-col">
      <Nav current="archive" isAdmin={user.role === "admin"} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <header>
          <h1 className="font-display text-title font-bold leading-none tracking-[-0.03em] text-star">
            Past briefs
          </h1>
          <p className="mt-3 text-body leading-[1.65] text-haze">
            Every brief Nyux has written for you, newest first.
          </p>
        </header>
        <div className="mt-8">
          {summaries.length === 0 ? (
            <div className="panel p-5 sm:p-6">
              <p className="text-body leading-[1.65] text-haze">
                {page > 1 ? "No briefs this far back." : "Your briefs will collect here once the first one is written."}
              </p>
              <Button asChild className="mt-4" variant="outline">
                <Link href={page > 1 ? "/archive" : "/dashboard"}>{page > 1 ? "Back to the newest" : "Go to today"}</Link>
              </Button>
            </div>
          ) : (
            <DigestList summaries={summaries} timezone={preferences.timezone} />
          )}
        </div>
        {page > 1 || hasOlder ? (
          <nav aria-label="Past brief pages" className="mt-6 flex items-center justify-between gap-3">
            {page > 1 ? (
              <Link href={href(page - 1)} className={pageLink}>
                <ChevronLeft className="size-4" aria-hidden />
                Newer
              </Link>
            ) : (
              <span />
            )}
            <span className="tabular text-sm text-haze">Page {page}</span>
            {hasOlder ? (
              <Link href={href(page + 1)} className={pageLink}>
                Older
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </main>
    </div>
  );
}
