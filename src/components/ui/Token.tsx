import type { ReviewStatus } from "@/lib/lab/types";

export type TokenTone = "ink" | "muted" | "signal" | "live" | "warn" | "alert";

const TONE: Record<TokenTone, string> = {
  ink: "text-ink",
  muted: "text-muted",
  signal: "text-signal-ink",
  live: "text-live",
  warn: "text-warn",
  alert: "text-alert",
};

/** [ ACTIVE ], [ PENDING ], [ ARCHIVED ]: state, always as a word. */
export function Token({
  children,
  tone = "muted",
  className = "",
}: {
  children: React.ReactNode;
  tone?: TokenTone;
  className?: string;
}) {
  return <span className={`token ${TONE[tone]} ${className}`}>{children}</span>;
}

const REVIEW: Record<ReviewStatus, { label: string; tone: TokenTone }> = {
  proposed: { label: "Pending", tone: "warn" },
  accepted: { label: "Accepted", tone: "live" },
  rejected: { label: "Rejected", tone: "alert" },
  deferred: { label: "Deferred", tone: "muted" },
};

export function ReviewToken({ status }: { status: ReviewStatus }) {
  const r = REVIEW[status];
  return <Token tone={r.tone}>{r.label}</Token>;
}
