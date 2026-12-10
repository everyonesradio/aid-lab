import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { authMode, safeNext } from "@/lib/auth/policy";
import { createClient } from "@/lib/supabase/server";

/**
 * Where the magic link lands. Handles the default PKCE link (?code=) and the
 * token-hash link (?token_hash=&type=) if the email template is customised.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  if (authMode(process.env) !== "on") return NextResponse.redirect(new URL("/", url.origin));

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("No code in the link.") };

  if (error) {
    console.error("[auth] callback failed:", error.message);
    return NextResponse.redirect(new URL("/auth/login?state=expired", url.origin));
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
