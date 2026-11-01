"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowUpRight } from "lucide-react";
import { unsaveStory } from "@/app/archive/actions";
import type { SavedStory } from "@/lib/data/saved";

type Story = Omit<SavedStory, "briefDate" | "savedAt"> & { briefLabel: string };

function sourceDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Removes a story at once and puts it back if the server refuses. */
export function SavedStoryList({ stories }: { stories: Story[] }) {
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [, startTransition] = useTransition();

  const setGone = (id: string, gone: boolean) =>
    setRemoved((current) => {
      const next = new Set(current);
      if (gone) next.add(id);
      else next.delete(id);
      return next;
    });

  const unsave = (id: string) => {
    setGone(id, true);
    startTransition(async () => {
      const result = await unsaveStory(id).catch(() => ({ success: false }));
      if (result.success) {
        toast.success("Removed from saved stories.");
      } else {
        setGone(id, false);
        toast.error("Could not remove that story. It is still saved. Try again.");
      }
    });
  };

  const visible = stories.filter((story) => !removed.has(story.id));
  if (visible.length === 0) {
    return (
      <div className="panel mt-8 p-5 sm:p-6">
        <p className="text-[1.0625rem] leading-[1.65] text-haze">
          No saved stories left. Tap the bookmark under any story in a brief to keep it here.
        </p>
      </div>
    );
  }

  return (
    <div className="sheet mt-8 px-5 py-4 sm:px-10 sm:py-6">
      {visible.map((story) => (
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
              From your {story.briefLabel} brief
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
            <button
              type="button"
              onClick={() => unsave(story.id)}
              className="min-h-11 rounded-full border border-rule px-4 text-sm font-medium text-ink-soft transition-colors hover:border-ink-soft hover:text-ink"
            >
              Unsave
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
