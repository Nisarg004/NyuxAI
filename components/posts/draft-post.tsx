"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { PenLine } from "lucide-react";
import { draftPost } from "@/app/posts/actions";
import { Button } from "@/components/ui/button";
import { MAX_TAKE_LENGTH, X_CHAR_LIMIT, type Platform } from "@/lib/posts/rules";
import type { DraftResult } from "@/lib/posts/service";

type Draft = Extract<DraftResult, { ok: true }>;

const LABELS: Record<Platform, string> = { linkedin: "LinkedIn", x: "X" };
const FIELD =
  "w-full rounded-[14px] border border-rule bg-white px-4 py-3 text-body-sm leading-[1.6] text-ink outline-none focus-visible:border-aurora";

/** "Draft post" under a story on a morning sheet: write, check, edit, copy. */
export function DraftPost({ digestItemId, sourceUrl }: { digestItemId: string; sourceUrl: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("linkedin");
  const [take, setTake] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const generate = () =>
    startTransition(async () => {
      setError("");
      try {
        const result = await draftPost(digestItemId, platform, take);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setDraft(result);
        setText(result.post);
      } catch (err) {
        console.error("[posts] draft request failed", err);
        setError("The draft couldn’t be written. Try again in a moment.");
      }
    });

  const choose = (next: Platform) => {
    setPlatform(next);
    setDraft(null);
    setText("");
  };

  // X shortens every link to 23 characters; the extra two are the blank line before it.
  const xLength = text.length + 25;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n\n${sourceUrl}`);
      toast.success("Copied with the source link.");
    } catch (err) {
      console.error("[posts] copy failed", err);
      toast.error("Copy didn’t work. Select the text and copy it yourself.");
    }
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rule px-4 text-sm font-medium text-ink transition-colors hover:border-ink-soft"
      >
        <PenLine className="size-4" aria-hidden />
        Draft post
      </button>

      {open ? (
        <div className="mt-3 space-y-3 rounded-[20px] bg-morning-2 p-4 sm:p-5">
          <div className="flex gap-2" role="group" aria-label="Where will you post it?">
            {(Object.keys(LABELS) as Platform[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => choose(p)}
                disabled={pending}
                aria-pressed={platform === p}
                className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
                  platform === p ? "border-ink bg-ink text-morning" : "border-rule text-ink-soft"
                }`}
              >
                {LABELS[p]}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor={`${id}-take`} className="text-sm font-medium text-ink">
              Your take <span className="font-normal text-ink-soft">(optional, but it makes the post yours)</span>
            </label>
            <textarea
              id={`${id}-take`}
              value={take}
              onChange={(e) => setTake(e.target.value)}
              maxLength={MAX_TAKE_LENGTH}
              rows={2}
              placeholder="What do you think about this?"
              className={`mt-1.5 ${FIELD}`}
            />
          </div>

          <Button variant="ink" onClick={generate} disabled={pending}>
            {pending ? "Writing and checking…" : draft ? "Write another" : "Write draft"}
          </Button>

          {error ? (
            <p role="alert" className="text-body-sm font-medium text-ink">
              {error}
            </p>
          ) : null}

          {draft ? (
            <div className="space-y-3">
              {draft.unsupportedClaims.length > 0 ? (
                <div role="alert" className="rounded-[14px] border-l-[3px] border-alarm bg-white px-4 py-3">
                  <p className="text-sm font-semibold text-ink">Check these before you post</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-body-sm text-ink">
                    {draft.unsupportedClaims.map((claim, i) => (
                      <li key={i}>{claim}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-ink-soft">
                  {draft.checked
                    ? "The automatic check found no unsupported claims. It can miss things, so read the source."
                    : "The fact check didn’t run. Compare every claim with the source."}
                </p>
              )}
              <label htmlFor={`${id}-post`} className="sr-only">
                Your draft
              </label>
              <textarea
                id={`${id}-post`}
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={platform === "linkedin" ? 11 : 4}
                className={FIELD}
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="ink" onClick={copy}>
                  Copy with source link
                </Button>
                <span className="text-sm text-ink-soft">
                  {platform === "x" ? `${xLength}/${X_CHAR_LIMIT} with link` : `${text.length} characters`}
                  {platform === "x" && xLength > X_CHAR_LIMIT ? " (too long)" : ""}
                </span>
              </div>
              <p className="text-sm text-ink-soft">
                {draft.usedVoice ? "Written using your saved writing style. " : "Add your past posts on the dashboard to make drafts sound like you. "}
                The check was run on the first version, not your edits. {draft.remaining} drafts left today.
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
