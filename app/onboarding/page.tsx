import Link from "next/link";
import { submitOnboarding } from "./actions";
import { Logo } from "@/components/brand/logo";
import { SectorPicker } from "@/components/onboarding/sector-picker";
import { TimezoneField } from "@/components/onboarding/timezone-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SECTORS } from "@/lib/sectors";

const ERRORS: Record<string, string> = {
  missing: "Add your email and name, then try again.",
  invalid: "That doesn't look like an email address. Check it and try again.",
  topics: "Choose at least one topic, then try again.",
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; role?: string; sectors?: string; name?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const prefillEmail = typeof sp.email === "string" ? sp.email : "";
  const prefillRole = typeof sp.role === "string" ? sp.role : "";
  const prefillSectors = (typeof sp.sectors === "string" ? sp.sectors.split(",") : [])
    .map((s) => s.trim())
    .filter((s) => (SECTORS as readonly string[]).includes(s));

  const prefillName = typeof sp.name === "string" ? sp.name : "";
  const error = sp.error ? ERRORS[sp.error] : undefined;

  return (
    <main className="horizon flex-1">
      <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6 sm:py-14">
        <Link href="/" aria-label="Nyux home" className="inline-flex min-h-11 items-center text-xl text-star">
          <Logo />
        </Link>

        <p className="mt-10 text-sm text-haze">Step 1 of 2: your brief. Next, confirm your email.</p>
        <h1 className="mt-3 font-display text-title font-bold leading-[0.95] tracking-[-0.035em] text-star">
          Set up your brief
        </h1>
        <p className="mt-4 max-w-[46ch] text-body leading-relaxed text-haze">
          Pick your topics and the time you read. Nyux sends one short brief at that time.
        </p>

        <form action={submitOnboarding} className="panel mt-10 space-y-7 p-5 sm:p-8">
          {error ? (
            <p role="alert" className="rounded-[14px] border border-alarm/40 bg-alarm/10 px-4 py-3 text-sm leading-relaxed text-alarm">
              {error}
            </p>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="email" className="text-star">
              Email
            </Label>
            <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={prefillEmail} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="name" className="text-star">
              Name
            </Label>
            <Input id="name" name="name" type="text" autoComplete="given-name" required defaultValue={prefillName} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="roleTitle" className="text-star">
              What you do <span className="font-normal text-haze">(optional)</span>
            </Label>
            <Input
              id="roleTitle"
              name="roleTitle"
              type="text"
              defaultValue={prefillRole}
              placeholder="For example, product manager"
            />
            <p className="text-sm text-haze">Each story then says why it matters to your work.</p>
          </div>
          <div className="space-y-3">
            <p className="text-sm font-medium text-star">Topics to follow</p>
            <SectorPicker initialSelected={prefillSectors} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="time" className="text-star">
                Delivery time
              </Label>
              <Input id="time" name="time" type="time" defaultValue="07:30" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="timezone" className="text-star">
                Timezone
              </Label>
              <TimezoneField />
            </div>
          </div>
          <div className="space-y-4 pt-1">
            <Button type="submit" size="lg" className="w-full">
              Continue
            </Button>
            <p className="text-sm text-haze">
              We&rsquo;ll email you a link to confirm your address. By continuing you agree to the{" "}
              <Link href="/terms" className="text-aurora underline underline-offset-4 hover:text-star">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="text-aurora underline underline-offset-4 hover:text-star">
                Privacy policy
              </Link>
              .
            </p>
          </div>
        </form>

        <p className="mt-8 text-sm text-haze">
          Already have an account?{" "}
          <Link href="/signin" className="text-aurora underline underline-offset-4 hover:text-star">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
