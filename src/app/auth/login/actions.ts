"use server";

import { headers } from "next/headers";

import { authMode, isResearcher, parseResearchers, safeNext } from "@/lib/auth/policy";
import { createClient } from "@/lib/supabase/server";

export interface LinkState {
  sent: boolean;
  error?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sends a magic link, but only to addresses on AID_RESEARCHERS. The reply is
 * the same either way so the form doesn't reveal who is on the list.
 */
export async function sendLink(_prev: LinkState, form: FormData): Promise<LinkState> {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!EMAIL.test(email)) return { sent: false, error: "Enter an email address." };
  if (authMode(process.env) !== "on") return { sent: false, error: "Sign-in isn't configured." };

  if (isResearcher(email, parseResearchers(process.env.AID_RESEARCHERS))) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
    const next = safeNext(String(form.get("next") ?? ""));
    const callback = new URL("/auth/callback", `${proto}://${host}`);
    if (next !== "/") callback.searchParams.set("next", next);

    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callback.toString(), shouldCreateUser: true },
    });
    // Logged, not shown: an error here would reveal the address is on the list.
    if (error) console.error("[auth] magic link failed:", error.status, error.message);
  }
  return { sent: true };
}
