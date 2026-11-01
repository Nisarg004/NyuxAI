import Link from "next/link";
import { requestSignIn, resendConfirmation } from "./actions";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ERRORS: Record<string, string> = {
  invalid: "That doesn't look like an email address. Check it and try again.",
  rate: "Too many links requested for that address. Try again in an hour.",
  expired: "That sign-in link has expired or was already used. Request a new one below.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string; email?: string; from?: string }>;
}) {
  const sp = await searchParams;
  const error = sp.error ? ERRORS[sp.error] : undefined;
  const sentTo = typeof sp.email === "string" && sp.email.includes("@") ? sp.email : null;
  const fromOnboarding = sp.from === "onboarding";

  return (
    <main className="horizon flex flex-1 flex-col items-center px-4 py-10 sm:px-6 sm:py-16">
      <Link href="/" aria-label="Nyux home" className="inline-flex min-h-11 items-center text-xl text-star">
        <Logo />
      </Link>

      <div className="panel mt-10 w-full max-w-md p-6 sm:p-8">
        {sp.sent ? (
          <>
            {fromOnboarding ? <p className="mb-3 text-sm text-haze">Step 2 of 2: confirm your email.</p> : null}
            <h1 className="font-display text-3xl font-bold leading-none tracking-[-0.03em] text-star">
              Check your inbox
            </h1>
            <p role="status" className="mt-4 leading-relaxed text-haze">
              {fromOnboarding ? "We sent a link" : "If there\u2019s an account for this address, we sent a link"}
              {sentTo ? (
                <>
                  {" "}
                  to <strong className="[overflow-wrap:anywhere] font-medium text-star">{sentTo}</strong>
                </>
              ) : null}
              . It works once and expires in 30 minutes.
            </p>
            <h2 className="mt-6 text-sm font-medium text-star">Nothing there?</h2>
            <p className="mt-1 text-sm leading-relaxed text-haze">Check spam. If it isn&rsquo;t there, send it again.</p>
            {sentTo ? (
              <form action={fromOnboarding ? resendConfirmation : requestSignIn} className="mt-4">
                <input type="hidden" name="email" value={sentTo} />
                <Button type="submit" variant="outline" className="w-full">
                  Send the link again
                </Button>
              </form>
            ) : null}
            <p className="mt-4 text-sm leading-relaxed text-haze">
              Wrong address?{" "}
              <Link
                href={fromOnboarding ? "/onboarding" : "/signin"}
                className="text-aurora underline underline-offset-4 hover:text-star"
              >
                {fromOnboarding ? "Start again with the right one" : "Use a different one"}
              </Link>
              .
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-3xl font-bold leading-none tracking-[-0.03em] text-star">
              Sign in to Nyux
            </h1>
            <p className="mt-3 leading-relaxed text-haze">
              We&rsquo;ll email you a link. No password needed.
            </p>
            <form action={requestSignIn} className="mt-7 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-star">
                  Email
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoFocus
                  aria-invalid={sp.error === "invalid" ? true : undefined}
                  aria-describedby={error ? "signin-error" : undefined}
                />
              </div>
              {error ? (
                <p
                  id="signin-error"
                  role="alert"
                  className="rounded-[14px] border border-alarm/40 bg-alarm/10 px-4 py-3 text-sm leading-relaxed text-alarm"
                >
                  {error}
                </p>
              ) : null}
              <Button type="submit" size="lg" className="w-full">
                Email me a sign-in link
              </Button>
            </form>
          </>
        )}
      </div>

      {sp.sent ? null : (
        <p className="mt-6 w-full max-w-md text-sm text-haze">
          New here?{" "}
          <Link href="/onboarding" className="text-aurora underline underline-offset-4 hover:text-star">
            Set up your brief
          </Link>
        </p>
      )}
    </main>
  );
}
