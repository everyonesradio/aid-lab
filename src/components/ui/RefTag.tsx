import Link from "next/link";

import { parseRef, type RefKind } from "@/lib/lab/refs";

const GLYPH: Record<RefKind, string> = {
  concept: "●",
  hypothesis: "◆",
  question: "?",
  contradiction: "×",
  procedure: "→",
  reflection: "↺",
  session: "§",
  self_model: "∗",
  message: "¶",
  claim: "∵",
};

export function refHref(code: string): string | null {
  const p = parseRef(code);
  if (!p) return null;
  switch (p.kind) {
    case "concept":
    case "hypothesis":
    case "question":
    case "contradiction":
    case "claim":
      return `/knowledge?focus=${code}`;
    case "session":
      return `/research/${p.id}`;
    case "reflection":
      return `/memory?view=reflections#${code}`;
    case "procedure":
      return `/memory?view=procedural#${code}`;
    case "self_model":
      return `/memory?view=self#${code}`;
    default:
      return null;
  }
}

export function RefTag({ code, title }: { code: string; title?: string }) {
  const p = parseRef(code);
  const glyph = p ? GLYPH[p.kind] : "·";
  const tone =
    p?.kind === "contradiction"
      ? "text-alert border-alert/30"
      : p?.kind === "hypothesis"
        ? "text-signal-ink border-signal/30"
        : "text-ink-2 border-line-2";
  const cls = `inline-flex items-center gap-1 border px-1 py-px font-mono text-[0.7rem] leading-4 tabular whitespace-nowrap align-baseline ${tone}`;
  const href = refHref(code);
  const body = (
    <>
      <span aria-hidden>{glyph}</span>
      {code}
    </>
  );
  return href ? (
    <Link
      href={href}
      title={title ?? p?.kind}
      className={`${cls} transition-colors hover:border-signal hover:bg-signal-soft`}
    >
      {body}
    </Link>
  ) : (
    <span title={title ?? p?.kind} className={cls}>
      {body}
    </span>
  );
}
