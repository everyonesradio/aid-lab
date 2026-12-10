import { NextResponse, type NextRequest } from "next/server";

import { authMode } from "@/lib/auth/policy";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (authMode(process.env) === "on") {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL("/auth/login?state=signedout", request.nextUrl.origin), {
    status: 303,
  });
}
