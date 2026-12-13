import Link from "next/link";

import { stamp } from "./format";
import { RefTag } from "./RefTag";

/**
 * A plain GET form: picking a date reloads the page with ?asOf=YYYY-MM-DD.
 * No client state, so the URL is the view and can be shared.
 */
export function AsOfForm({
  action,
  value,
  hidden = {},
  max,
}: {
  action: string;
  value: string | null;
  hidden?: Record<string, string>;
  max: string;
}) {
  return (
    <form action={action} method="get" className="flex flex-wrap items-end gap-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="block">
        <span className="label">As of</span>
        <input
          type="date"
          name="asOf"
          defaultValue={value ?? ""}
          max={max}
          required
          className="mt-1.5 block border border-line-2 bg-paper px-3 py-1.5 font-mono text-sm tabular outline-none focus:border-signal"
        />
      </label>
      <button
        type="submit"
        className="border border-ink bg-ink px-3 py-1.5 font-mono text-[0.68rem] tracking-[0.08em] text-paper uppercase hover:bg-ink-2"
      >
        Show
      </button>
      {value && (
        <Link
          href={`${action}${Object.keys(hidden).length ? `?${new URLSearchParams(hidden)}` : ""}`}
          className="px-1 py-1.5 font-mono text-[0.68rem] tracking-[0.08em] text-muted uppercase hover:text-ink"
        >
          Back to now
        </Link>
      )}
    </form>
  );
}

/** One record that was held on the chosen date, with the period it was held. */
export function HeldRow({
  code,
  title,
  detail,
  from,
  until,
}: {
  code: string;
  title: string;
  detail?: string | null;
  from: string;
  until: string | null;
}) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <RefTag code={code} />
        <span className="text-[0.95rem] leading-snug text-ink">{title}</span>
      </div>
      {detail && <p className="mt-1 text-sm leading-relaxed text-ink-2">{detail}</p>}
      <p className="mt-1 font-mono text-[0.68rem] text-muted tabular">
        held {stamp(from)} → {until ? stamp(until) : "now"} UTC
      </p>
    </li>
  );
}
