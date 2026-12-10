"use client";

import { useActionState } from "react";

import { sendLink, type LinkState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LinkState, FormData>(sendLink, { sent: false });

  if (state.sent) {
    return (
      <p role="status" className="text-[0.9rem] leading-6 text-ink-2">
        If that address is on this lab&apos;s researcher list, a sign-in link is on its way. Open it
        in this browser.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <label
        htmlFor="email"
        className="block font-mono text-[0.66rem] tracking-[0.12em] text-muted uppercase"
      >
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        autoFocus
        className="w-full border border-line-2 bg-card px-3 py-2 text-[0.95rem] text-ink outline-none focus:border-signal"
      />
      {state.error && (
        <p role="alert" className="text-[0.85rem] text-alert">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full bg-ink px-3 py-2 text-[0.9rem] text-paper transition-opacity disabled:opacity-60"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
