import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Wordmark } from "@/components/brand/Mark";
import { safeNext } from "@/lib/auth/policy";
import { getResearcher } from "@/lib/auth/session";

import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

const NOTES: Record<string, string> = {
  expired: "That link has expired or was already used. Ask for a new one.",
  signedout: "Signed out.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; state?: string }>;
}) {
  const { next, state } = await searchParams;
  const who = await getResearcher();
  if (who.mode === "off" || (who.email && who.allowed)) redirect(safeNext(next));
  const unavailable = who.mode === "misconfigured" || state === "unavailable";
  const denied = Boolean(who.email && !who.allowed);

  return (
    <main id="main" className="grid min-h-dvh place-items-center px-5">
      <div className="w-full max-w-sm">
        <Wordmark />
        <p className="mt-2 mb-8 font-mono text-[0.62rem] tracking-[0.08em] text-faint uppercase">
          Artificial Intellectual Development Laboratory
        </p>

        <div className="border border-line bg-card p-5">
          <h1 className="mb-1 text-[1.05rem] text-ink">Sign in</h1>
          <p className="mb-5 text-[0.85rem] leading-5 text-muted">
            The lab is open to its researchers only. Sign-in is by email link; there is no password.
          </p>

          {unavailable ? (
            <p role="alert" className="text-[0.85rem] text-warn">
              Sign-in isn&apos;t configured on this deployment, so the lab is closed.
            </p>
          ) : denied ? (
            <div className="space-y-4">
              <p role="alert" className="text-[0.85rem] leading-5 text-warn">
                {who.email} is signed in but isn&apos;t on this lab&apos;s researcher list.
              </p>
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="text-[0.85rem] text-ink underline underline-offset-2"
                >
                  Sign out
                </button>
              </form>
            </div>
          ) : (
            <>
              {state && NOTES[state] && (
                <p role="status" className="mb-4 text-[0.85rem] text-muted">
                  {NOTES[state]}
                </p>
              )}
              <LoginForm next={safeNext(next)} />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
