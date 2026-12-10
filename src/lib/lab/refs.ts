/**
 * Every record in the lab has a short, citable code: C-014, H-007, Q-003.
 * The agent cites these in its answers and reflections cite them in output,
 * which is how provenance survives a round trip through the model.
 */
export const REF_KINDS = {
  S: "session",
  M: "message",
  R: "reflection",
  C: "concept",
  H: "hypothesis",
  Q: "question",
  X: "contradiction",
  P: "procedure",
  A: "self_model",
  K: "claim",
} as const;

export type RefPrefix = keyof typeof REF_KINDS;
export type RefKind = (typeof REF_KINDS)[RefPrefix];

const PREFIX_BY_KIND = Object.fromEntries(
  Object.entries(REF_KINDS).map(([p, k]) => [k, p]),
) as Record<RefKind, RefPrefix>;

export function ref(kind: RefKind, id: number): string {
  return `${PREFIX_BY_KIND[kind]}-${String(id).padStart(3, "0")}`;
}

export function parseRef(code: string): { kind: RefKind; id: number } | null {
  const m = /^([SMRCHQXPAK])-0*(\d+)$/.exec(code.trim().toUpperCase());
  if (!m) return null;
  return { kind: REF_KINDS[m[1] as RefPrefix], id: Number(m[2]) };
}

export const REF_PATTERN = /\b([SMRCHQXPAK])-(\d{1,6})\b/g;

/** Unique refs mentioned in a piece of text, in order of first appearance. */
export function refsIn(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(REF_PATTERN)) {
    seen.add(`${m[1]}-${m[2].padStart(3, "0")}`);
  }
  return [...seen];
}

export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
