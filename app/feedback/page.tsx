import type { Metadata } from "next";
import Link from "next/link";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { confirmEmailFeedback } from "./actions";
import { feedbackStory, verifyFeedbackToken } from "@/lib/email-feedback";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Story feedback", robots: { index: false } };

// The emailed thumbs only open this page; the POST below records the signal, so a
// mail scanner that prefetches every link in the email can't rate stories for anyone.
export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string; s?: string; done?: string; error?: string }>;
}) {
  const { t, s, done, error } = await searchParams;
  const link = t && !error ? verifyFeedbackToken(t) : null;
  const story = link ? await feedbackStory(link.digestItemId, link.userId) : null;
  const preferred = s === "down" ? "down" : "up";

  const title = "font-display text-3xl font-bold leading-none tracking-[-0.03em] text-star";
  const textLink = "text-aurora underline underline-offset-4 hover:text-star";

  return (
    <main className="horizon flex flex-1 flex-col items-center px-4 py-10 sm:px-6 sm:py-16">
      <Link href="/" aria-label="Nyux home" className="inline-flex min-h-11 items-center text-xl text-star">
        <Logo />
      </Link>

      <div className="panel mt-10 w-full max-w-md p-6 sm:p-8">
        {done ? (
          <>
            <h1 className={title}>Thanks, noted</h1>
            <p className="mt-4 leading-relaxed text-haze">
              {done === "down"
                ? "Nyux will pick fewer stories like that one."
                : "Nyux will pick more stories like that one."}{" "}
              Your briefs adjust after a few ratings.
            </p>
            <Button asChild variant="outline" size="lg" className="mt-7 w-full">
              <Link href="/dashboard">Open Nyux</Link>
            </Button>
          </>
        ) : !story || !t ? (
          <>
            <h1 className={title}>This link isn&rsquo;t valid</h1>
            <p className="mt-4 leading-relaxed text-haze">
              It may have expired. You can rate any story from your briefs after you{" "}
              <Link href="/signin" className={textLink}>
                sign in
              </Link>
              .
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-haze">{story.sector}</p>
            <h1 className="mt-2 font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-star">
              {story.headline}
            </h1>
            <p className="mt-4 leading-relaxed text-haze">Want more stories like this one in your brief?</p>
            <form action={confirmEmailFeedback} className="mt-7 grid gap-3 min-[400px]:grid-cols-2">
              <input type="hidden" name="token" value={t} />
              <Button
                type="submit"
                name="signal"
                value="up"
                size="lg"
                variant={preferred === "up" ? "default" : "outline"}
                className="w-full"
              >
                <ThumbsUp aria-hidden />
                More like this
              </Button>
              <Button
                type="submit"
                name="signal"
                value="down"
                size="lg"
                variant={preferred === "down" ? "default" : "outline"}
                className="w-full"
              >
                <ThumbsDown aria-hidden />
                Less like this
              </Button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
