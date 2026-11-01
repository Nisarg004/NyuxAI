"use client";

import { deleteAccount } from "@/app/auth/actions";

// Tucked away: it is rarely needed and should never compete with the brief.
export function DeleteAccount() {
  return (
    <details className="px-5 text-sm text-haze">
      <summary className="flex min-h-11 cursor-pointer items-center hover:text-star">Delete account</summary>
      <form
        action={deleteAccount}
        onSubmit={(e) => {
          if (!window.confirm("Delete your account and every brief in your archive? This can't be undone.")) {
            e.preventDefault();
          }
        }}
      >
        <p className="leading-[1.55]">This removes every brief and all of your feedback. It can&rsquo;t be undone.</p>
        <button
          type="submit"
          className="mt-3 min-h-11 rounded-full border border-alarm/40 px-4 text-sm text-alarm transition-colors hover:border-alarm hover:bg-alarm/10"
        >
          Delete my account
        </button>
      </form>
    </details>
  );
}
