"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Bookmark, ThumbsDown, ThumbsUp, type LucideIcon } from "lucide-react";
import { submitFeedback, unsaveStory } from "@/app/archive/actions";

type Signal = "up" | "down" | "save";

const OPTIONS: { signal: Signal; label: string; Icon: LucideIcon }[] = [
  { signal: "up", label: "More like this", Icon: ThumbsUp },
  { signal: "down", label: "Less like this", Icon: ThumbsDown },
  { signal: "save", label: "Save this story", Icon: Bookmark },
];

/** Small round icon buttons on a morning sheet; the chosen one fills with ink. */
export function FeedbackButtons({ digestItemId, initial }: { digestItemId: string; initial: Signal | null }) {
  const [signal, setSignal] = useState(initial);
  const [announcement, setAnnouncement] = useState("");

  // Changes at once and puts the old choice back if the server refuses.
  const send = async (next: Signal) => {
    const previous = signal;
    const unsaving = next === "save" && previous === "save";
    setSignal(unsaving ? null : next);
    setAnnouncement(unsaving ? "Removed from saved stories." : next === "save" ? "Saved." : "Thanks. Noted.");
    try {
      const result = unsaving ? await unsaveStory(digestItemId) : await submitFeedback(digestItemId, next);
      if (!result.success) throw new Error(result.error);
    } catch (err) {
      console.error("[feedback] not saved", err);
      setSignal(previous);
      setAnnouncement("");
      toast.error("That didn\u2019t save. Your choice was undone. Try again.");
    }
  };

  return (
    <div className="flex gap-1.5" role="group" aria-label="Feedback on this story">
      {OPTIONS.map(({ signal: value, label, Icon }) => {
        const selected = signal === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => send(value)}
            aria-pressed={selected}
            aria-label={value === "save" && selected ? "Unsave this story" : label}
            title={value === "save" && selected ? "Unsave this story" : label}
            className={`inline-flex size-11 items-center justify-center rounded-full border transition-colors ${
              selected
                ? "border-ink bg-ink text-morning"
                : "border-rule bg-morning text-ink-soft hover:border-ink-soft hover:text-ink"
            }`}
          >
            <Icon className="size-4" fill={selected ? "currentColor" : "none"} aria-hidden />
          </button>
        );
      })}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
