import "server-only";

import { createClient } from "@/lib/supabase/server";

import { runAsResearcher } from "./context";
import { authMode, decide, isResearcher, parseResearchers, type AuthMode } from "./policy";

export interface Researcher {
  mode: AuthMode;
  email: string | null;
  allowed: boolean;
}

/** Who is asking. Verifies the Supabase session; never trusts a header. */
export async function getResearcher(): Promise<Researcher> {
  const mode = authMode(process.env);
  if (mode !== "on") return { mode, email: null, allowed: mode === "off" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;
  const allowed = isResearcher(email, parseResearchers(process.env.AID_RESEARCHERS));
  return { mode, email, allowed };
}

/**
 * Wraps an API route: checks the researcher again (the proxy is the first
 * gate, not the only one) and records who acted on the events it writes.
 */
export function withResearcher<C>(
  handler: (req: Request, ctx: C) => Promise<Response>,
): (req: Request, ctx: C) => Promise<Response> {
  return async (req, ctx) => {
    const who = await getResearcher();
    const d = decide({ ...who, path: new URL(req.url).pathname });
    if (d.kind === "json") return Response.json({ error: d.error }, { status: d.status });
    return runAsResearcher(who.email, () => handler(req, ctx));
  };
}
