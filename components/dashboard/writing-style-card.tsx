"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { removeWritingStyle, saveWritingStyle } from "@/app/posts/actions";
import { Button } from "@/components/ui/button";
import { MAX_PASTE_LENGTH } from "@/lib/posts/rules";

/** Where a reader pastes past posts so drafts can sound like them. */
export function WritingStyleCard({ samples, styleGuide }: { samples: string[]; styleGuide: string | null }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(samples.join("\n---\n"));
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const result = await saveWritingStyle(text).catch(() => ({ ok: false as const, error: "Couldn’t save. Try again." }));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Saved ${result.count} ${result.count === 1 ? "post" : "posts"}.`);
      setEditing(false);
    });

  const remove = () =>
    startTransition(async () => {
      const result = await removeWritingStyle().catch(() => ({ ok: false }));
      if (!result.ok) {
        toast.error("Couldn’t delete. Try again.");
        return;
      }
      setText("");
      setEditing(false);
      toast.success("Your past posts were deleted.");
    });

  return (
    <section>
      <h2 className="font-display text-lg font-semibold text-star">Your writing style</h2>
      <p className="mt-1 text-sm leading-[1.55] text-haze">
        {samples.length > 0
          ? `Drafts use ${samples.length} of your past ${samples.length === 1 ? "post" : "posts"}.`
          : "Paste a few of your past posts so drafts sound like you."}
      </p>

      {editing ? (
        <div className="mt-3 space-y-3">
          <label htmlFor="past-posts" className="text-sm text-haze">
            Put a line with only --- between posts. They’re sent to OpenAI to learn your style.
          </label>
          <textarea
            id="past-posts"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_PASTE_LENGTH}
            rows={10}
            className="w-full rounded-[14px] border border-input bg-night/60 px-3 py-2 text-sm text-star outline-none focus-visible:border-aurora"
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={save} disabled={pending}>
              {pending ? "Working…" : "Save posts"}
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditing(true)}>
            {samples.length > 0 ? "Edit posts" : "Add posts"}
          </Button>
          {samples.length > 0 ? (
            <Button variant="ghost" onClick={remove} disabled={pending}>
              Delete
            </Button>
          ) : null}
        </div>
      )}

      {styleGuide && !editing ? (
        <details className="mt-3 text-sm text-haze">
          <summary className="cursor-pointer">What Nyux learned</summary>
          <p className="mt-2 whitespace-pre-wrap leading-[1.55]">{styleGuide}</p>
        </details>
      ) : null}
    </section>
  );
}
