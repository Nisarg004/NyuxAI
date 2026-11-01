import Link from "next/link";
import { DateTime } from "luxon";
import { requireUser } from "@/lib/session";
import { getSavedStories } from "@/lib/data/saved";
import { Nav } from "@/components/nav";
import { SavedStoryList } from "@/components/archive/saved-story-list";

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
          <SavedStoryList
            stories={stories.map((story) => ({
              ...story,
              briefLabel: DateTime.fromJSDate(story.briefDate, { zone: preferences.timezone }).toFormat("cccc d LLLL"),
            }))}
          />
        )}
      </main>
    </div>
  );
}
