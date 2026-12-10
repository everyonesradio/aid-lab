/**
 * Who may use the lab. Pure functions, so the rules are testable without
 * Supabase or a request.
 *
 * - On Vercel, auth is always on. Missing Supabase config fails closed.
 * - Locally, auth is on when Supabase is configured, unless AID_AUTH=off.
 * - Being signed in is not enough: the email must be on AID_RESEARCHERS.
 */

export type AuthMode = "on" | "off" | "misconfigured";

type Env = Record<string, string | undefined>;

export function authMode(env: Env): AuthMode {
  const configured = Boolean(
    env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  if (env.VERCEL) return configured ? "on" : "misconfigured";
  if (env.AID_AUTH === "off") return "off";
  return configured ? "on" : "off";
}

export function parseResearchers(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes("@")),
  );
}

export function isResearcher(email: string | null | undefined, list: Set<string>): boolean {
  return Boolean(email) && list.has(email!.trim().toLowerCase());
}

/** Paths a signed-out visitor can reach. */
export function isPublicPath(path: string): boolean {
  return path === "/auth" || path.startsWith("/auth/");
}

/** Only same-site paths; anything else goes home. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  if (isPublicPath(next.split(/[?#]/)[0])) return "/";
  return next;
}

export type Decision =
  | { kind: "pass" }
  | { kind: "login"; next: string }
  | { kind: "denied" }
  | { kind: "unavailable" }
  | { kind: "json"; status: 401 | 403 | 503; error: string };

export function decide(input: {
  mode: AuthMode;
  path: string;
  search?: string;
  email: string | null;
  allowed: boolean;
}): Decision {
  const { mode, path, email, allowed } = input;
  if (mode === "off" || isPublicPath(path)) return { kind: "pass" };
  const api = path.startsWith("/api/");
  if (mode === "misconfigured") {
    return api
      ? { kind: "json", status: 503, error: "Sign-in is not configured." }
      : { kind: "unavailable" };
  }
  if (!email) {
    return api
      ? { kind: "json", status: 401, error: "Sign in first." }
      : { kind: "login", next: path + (input.search ?? "") };
  }
  if (!allowed) {
    return api
      ? { kind: "json", status: 403, error: "Not on the researcher list." }
      : { kind: "denied" };
  }
  return { kind: "pass" };
}
