import { describe, expect, it } from "vitest";

import { authMode, decide, isResearcher, parseResearchers, safeNext } from "./policy";

const supabase = {
  NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
};

describe("authMode", () => {
  it("is always on for Vercel, and fails closed without config", () => {
    expect(authMode({ VERCEL: "1", ...supabase })).toBe("on");
    expect(authMode({ VERCEL: "1", AID_AUTH: "off", ...supabase })).toBe("on");
    expect(authMode({ VERCEL: "1" })).toBe("misconfigured");
  });
  it("is on locally when configured, unless turned off", () => {
    expect(authMode({ ...supabase })).toBe("on");
    expect(authMode({ AID_AUTH: "off", ...supabase })).toBe("off");
    expect(authMode({})).toBe("off");
  });
});

describe("researcher list", () => {
  it("parses commas, spaces and case", () => {
    const list = parseResearchers(" Ada@Lab.org, grace@lab.org;\nnot-an-email ");
    expect([...list]).toEqual(["ada@lab.org", "grace@lab.org"]);
    expect(isResearcher("ADA@lab.org", list)).toBe(true);
    expect(isResearcher("eve@lab.org", list)).toBe(false);
    expect(isResearcher(null, list)).toBe(false);
  });
  it("allows no one when unset", () => {
    expect(parseResearchers(undefined).size).toBe(0);
  });
});

describe("safeNext", () => {
  it("keeps same-site paths only", () => {
    expect(safeNext("/research/3?x=1")).toBe("/research/3?x=1");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("/auth/login")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});

describe("decide", () => {
  const base = { mode: "on" as const, email: null, allowed: false };
  it("lets anyone reach sign-in", () => {
    expect(decide({ ...base, path: "/auth/login" }).kind).toBe("pass");
  });
  it("sends signed-out pages to sign-in, with where they were going", () => {
    expect(decide({ ...base, path: "/memory", search: "?view=review" })).toEqual({
      kind: "login",
      next: "/memory?view=review",
    });
  });
  it("answers the API in JSON", () => {
    expect(decide({ ...base, path: "/api/export" })).toMatchObject({ kind: "json", status: 401 });
    expect(decide({ ...base, path: "/api/export", email: "eve@x.org" })).toMatchObject({
      kind: "json",
      status: 403,
    });
  });
  it("denies signed-in people who are not on the list", () => {
    expect(decide({ ...base, path: "/", email: "eve@x.org" }).kind).toBe("denied");
  });
  it("passes researchers", () => {
    expect(decide({ ...base, path: "/", email: "ada@x.org", allowed: true }).kind).toBe("pass");
  });
  it("fails closed when misconfigured", () => {
    expect(decide({ ...base, mode: "misconfigured", path: "/" }).kind).toBe("unavailable");
    expect(decide({ ...base, mode: "misconfigured", path: "/api/x" })).toMatchObject({
      status: 503,
    });
  });
  it("passes everything when off", () => {
    expect(decide({ ...base, mode: "off", path: "/api/export" }).kind).toBe("pass");
  });
});
