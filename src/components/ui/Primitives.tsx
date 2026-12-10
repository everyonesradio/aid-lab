import type { ReactNode } from "react";

import { meter, pad } from "./format";

/** "02 ── ACTIVE QUESTIONS ───────────" */
export function SectionLabel({
  index,
  children,
  aside,
}: {
  index?: number | string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      {index !== undefined && (
        <span className="label tabular text-faint">
          {typeof index === "number" ? pad(index, 2) : index}
        </span>
      )}
      <h2 className="label text-ink-2">{children}</h2>
      <span aria-hidden className="h-px flex-1 bg-line" />
      {aside && <div className="label">{aside}</div>}
    </div>
  );
}

export function Panel({
  children,
  className = "",
  as: As = "section",
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article" | "aside";
}) {
  return (
    <As className={`border border-line bg-card/80 backdrop-blur-[1px] ${className}`}>{children}</As>
  );
}

export function Readout({
  label,
  value,
  tone = "ink",
  hint,
}: {
  label: string;
  value: ReactNode;
  tone?: "ink" | "live" | "warn" | "alert" | "signal" | "muted";
  hint?: string;
}) {
  const color = {
    ink: "text-ink",
    live: "text-live",
    warn: "text-warn",
    alert: "text-alert",
    signal: "text-signal-ink",
    muted: "text-muted",
  }[tone];
  return (
    <div className="min-w-0" title={hint}>
      <div className="label truncate">{label}</div>
      <div className={`mt-1 truncate font-mono text-sm tabular ${color}`}>{value}</div>
    </div>
  );
}

export function StatusDot({ tone }: { tone: "live" | "warn" | "alert" | "muted" }) {
  const color = { live: "bg-live", warn: "bg-warn", alert: "bg-alert", muted: "bg-faint" }[tone];
  return (
    <span className="relative inline-flex size-2" aria-hidden>
      {tone === "live" && (
        <span
          className={`absolute inset-0 animate-ping rounded-full opacity-40 motion-reduce:hidden ${color}`}
        />
      )}
      <span className={`relative inline-flex size-2 rounded-full ${color}`} />
    </span>
  );
}

export function Confidence({ value, width = 10 }: { value: number; width?: number }) {
  return (
    <span
      className="inline-flex items-center gap-2 font-mono text-xs tabular"
      title={`Confidence ${value.toFixed(2)}`}
    >
      <span className="text-signal" aria-hidden>
        {meter(value, width)}
      </span>
      <span className="text-muted">{value.toFixed(2)}</span>
    </span>
  );
}

export function Empty({ children, ascii }: { children: ReactNode; ascii?: string }) {
  return (
    <div className="flex flex-col items-start gap-3 py-6">
      {ascii && (
        <pre className="ascii text-xs text-faint" aria-hidden>
          {ascii}
        </pre>
      )}
      <p className="max-w-prose text-sm text-muted">{children}</p>
    </div>
  );
}

export function PageHeader({
  code,
  title,
  lede,
  aside,
}: {
  code: string;
  title: ReactNode;
  lede?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header className="grid gap-6 border-b border-line pb-8 md:grid-cols-[1fr_auto] md:items-end">
      <div>
        <p className="label text-signal-ink">{code}</p>
        <h1 className="mt-3 text-3xl leading-tight font-semibold tracking-[-0.02em] text-ink md:text-[2.5rem]">
          {title}
        </h1>
        {lede && (
          <p className="mt-4 max-w-2xl text-[0.975rem] leading-relaxed text-muted">{lede}</p>
        )}
      </div>
      {aside}
    </header>
  );
}
