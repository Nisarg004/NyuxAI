import Link from "next/link";
import { DateTime } from "luxon";
import { ArrowUpRight } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getSavedStories } from "@/lib/data/saved";
import { Nav } from "@/components/nav";
import { FeedbackButtons } from "@/components/archive/feedback-buttons";

function sourceDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default async function SavedPage() {
  const { user, preferences } = await requireUser();
  const stories = await getSavedStories(user.id);

  return (
    <div className="horizon flex min-h-screen flex-1 flex-col">
      <Nav current="saved" isAdmin={user.role === "admin"} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <header>
          <h1 className="font-display text-[clamp(2rem,4vw,3.25rem)] font-bold leading-none tracking-[-0.03em] text-star">
            Saved stories
          </h1>
          <p className="mt-3 text-[1.0625rem] leading-[1.65] text-haze">
            Stories you kept with the bookmark button, newest save first.
          </p>
        </header>

        {stories.length === 0 ? (
          <div className="panel mt-8 p-5 sm:p-6">
            <p className="text-[1.0625rem] leading-[1.65] text-haze">
              Nothing saved yet. Tap the bookmark under any story in{" "}
              <Link href="/dashboard" className="text-aurora underline underline-offset-4 hover:text-star">
                today&rsquo;s brief
              </Link>{" "}
              to keep it here.
            </p>
          </div>
        ) : (
          <div className="sheet mt-8 px-5 py-4 sm:px-10 sm:py-6">
            {stories.map((story) => {
              const briefDate = DateTime.fromJSDate(story.briefDate, { zone: preferences.timezone });
              return (
                <article key={story.id} className="border-b border-rule py-7 last:border-0">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
                    <span className="inline-flex items-center gap-2">
                      <span className="size-1.5 rounded-full bg-aurora" aria-hidden />
                      {story.sector}
                    </span>
                    <Link
                      href={`/archive/${story.digestId}`}
                      className="underline decoration-rule underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
                    >
                      From your {briefDate.toFormat("cccc d LLLL")} brief
                    </Link>
                  </p>
                  <h2 className="mt-3 font-display text-[1.375rem] font-semibold leading-[1.2] tracking-[-0.015em] text-ink sm:text-[1.5rem]">
                    {story.headline}
                  </h2>
                  <p className="mt-3 text-[1.0625rem] leading-[1.65] text-ink/90">{story.summary}</p>
                  {story.whyItMatters ? (
                    <div className="mt-4 rounded-2xl border-l-[3px] border-aurora bg-morning-2 px-4 py-3.5 sm:px-5">
                      <p className="text-sm font-semibold text-ink">Why it matters</p>
                      <p className="mt-1 text-[0.975rem] leading-[1.6] text-ink">{story.whyItMatters}</p>
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <a
                      href={story.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-w-0 items-center gap-1 rounded-full text-sm font-medium text-ink-soft underline decoration-rule underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
                    >
                      <span className="truncate">Source: {sourceDomain(story.sourceUrl)}</span>
                      <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                    <FeedbackButtons digestItemId={story.id} initial="save" />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
