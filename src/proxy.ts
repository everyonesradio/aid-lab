import { NextResponse, type NextRequest } from "next/server";

import { authMode, decide, isResearcher, parseResearchers } from "@/lib/auth/policy";
import { updateSession } from "@/lib/supabase/middleware";

/** First gate: every page and API call needs a researcher. Routes check again. */
export async function proxy(request: NextRequest) {
  const mode = authMode(process.env);
  const { pathname, search } = request.nextUrl;

  const session = mode === "on" ? await updateSession(request) : null;
  const email = session?.email ?? null;
  const allowed = isResearcher(email, parseResearchers(process.env.AID_RESEARCHERS));
  const d = decide({ mode, path: pathname, search, email, allowed });

  const respond = (res: NextResponse) => {
    session?.response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  switch (d.kind) {
    case "pass":
      return session?.response ?? NextResponse.next();
    case "json":
      return respond(NextResponse.json({ error: d.error }, { status: d.status }));
    default: {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/login";
      url.search = "";
      if (d.kind === "login" && d.next !== "/") url.searchParams.set("next", d.next);
      if (d.kind === "denied") url.searchParams.set("state", "denied");
      if (d.kind === "unavailable") url.searchParams.set("state", "unavailable");
      return respond(NextResponse.redirect(url));
    }
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:png|jpg|svg|webp|ico)$).*)",
  ],
};
