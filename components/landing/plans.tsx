import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

const FREE = [
  "A daily brief at the hour you choose",
  "Any of five topics",
  "Written for your role, if you tell us it",
  "Every past brief, kept in your archive",
  "Thumbs up or down on any story",
];

export function Plans() {
  return (
    <section id="plans" className="scroll-mt-6 border-t border-line/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-24 md:grid-cols-2 md:items-start">
        <div>
          <h2 className="font-display text-title font-bold leading-[1] tracking-[-0.035em] text-star">
            Free while we&rsquo;re in early access.
          </h2>
          <p className="mt-5 max-w-xl text-body leading-[1.65] text-haze">
            Everything Nyux does today costs nothing. If that changes you&rsquo;ll hear first, and nothing is ever
            charged without you choosing it.
          </p>
        </div>
        <div className="sheet flex flex-col p-8">
          <ul className="space-y-3">
            {FREE.map((line) => (
              <li key={line} className="flex gap-3 text-body-sm leading-[1.5] text-ink">
                <Check className="mt-0.5 size-4 shrink-0 text-ink-soft" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
          <Button asChild variant="ink" size="lg" className="mt-8 self-start">
            <Link href="/onboarding">Sign up free</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
