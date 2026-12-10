"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { eventMeta } from "@/components/log/EventLine";
import { RecordRow } from "@/components/review/RecordRow";
import { stamp } from "@/components/ui/format";
import { Confidence } from "@/components/ui/Primitives";
import { RefTag } from "@/components/ui/RefTag";
import { ReviewToken, Token } from "@/components/ui/Token";
import type { GraphNode, Knowledge } from "@/lib/lab/graph";

const KINDS = [
  { kind: "concept", label: "Concepts", glyph: "●" },
  { kind: "hypothesis", label: "Hypotheses", glyph: "◆" },
  { kind: "question", label: "Questions", glyph: "?" },
  { kind: "contradiction", label: "Contradictions", glyph: "×" },
  { kind: "claim", label: "Artifacts", glyph: "∵" },
] as const;

function Shape({ node, active, dim }: { node: GraphNode; active: boolean; dim: boolean }) {
  const tentative = node.status !== "accepted";
  const r = 7 + Math.min(6, node.weight * 1.2);
  const stroke =
    node.kind === "contradiction"
      ? "var(--color-alert)"
      : node.kind === "hypothesis"
        ? "var(--color-signal)"
        : "var(--color-ink)";
  const fill = active
    ? stroke
    : tentative
      ? "var(--color-paper)"
      : node.kind === "hypothesis"
        ? "var(--color-signal)"
        : node.kind === "concept"
          ? "var(--color-ink)"
          : "var(--color-card)";
  const common = {
    stroke,
    strokeWidth: active ? 2.25 : 1.5,
    strokeDasharray: tentative ? "3 2.5" : undefined,
    fill,
    opacity: dim ? 0.25 : 1,
  };
  switch (node.kind) {
    case "hypothesis":
      return (
        <rect
          x={-r * 0.8}
          y={-r * 0.8}
          width={r * 1.6}
          height={r * 1.6}
          transform="rotate(45)"
          {...common}
        />
      );
    case "question":
      return <rect x={-r * 0.85} y={-r * 0.85} width={r * 1.7} height={r * 1.7} {...common} />;
    case "contradiction":
      return (
        <g opacity={common.opacity} stroke={stroke} strokeWidth={2}>
          <line x1={-r * 0.8} y1={-r * 0.8} x2={r * 0.8} y2={r * 0.8} />
          <line x1={r * 0.8} y1={-r * 0.8} x2={-r * 0.8} y2={r * 0.8} />
        </g>
      );
    case "claim":
      return <path d={`M0 ${-r} L${r} ${r * 0.8} L${-r} ${r * 0.8} Z`} {...common} />;
    default:
      return <circle r={r} {...common} />;
  }
}

export function Explorer({ data, focus }: { data: Knowledge; focus: string | null }) {
  const [selected, setSelected] = useState<string | null>(
    focus && data.records[focus] ? focus : null,
  );
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [view, setView] = useState<"graph" | "list">("graph");

  const byCode = useMemo(() => new Map(data.nodes.map((n) => [n.code, n])), [data.nodes]);
  const neighbours = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of data.edges) {
      (m.get(e.source) ?? m.set(e.source, new Set()).get(e.source)!).add(e.target);
      (m.get(e.target) ?? m.set(e.target, new Set()).get(e.target)!).add(e.source);
    }
    return m;
  }, [data.edges]);

  const q = query.trim().toLowerCase();
  const matches = (code: string) => {
    const r = data.records[code];
    if (hidden.has(r.kind)) return false;
    if (!q) return true;
    return (
      code.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      (r.body ?? "").toLowerCase().includes(q)
    );
  };
  const near = selected ? neighbours.get(selected) : null;
  const isDim = (code: string) =>
    !matches(code) || (!!selected && code !== selected && !near?.has(code));

  const select = (code: string | null) => {
    setSelected(code);
    const url = new URL(window.location.href);
    if (code) url.searchParams.set("focus", code);
    else url.searchParams.delete("focus");
    window.history.replaceState(null, "", url);
  };

  const record = selected ? data.records[selected] : null;
  const listed = data.nodes.filter((n) => matches(n.code)).sort((a, b) => b.weight - a.weight);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="kq" className="sr-only">
            Filter records
          </label>
          <input
            id="kq"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by code or text"
            className="w-56 border border-line-2 bg-card px-3 py-1.5 text-sm outline-none focus:border-signal"
          />
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              aria-pressed={!hidden.has(k.kind)}
              onClick={() => {
                const next = new Set(hidden);
                if (next.has(k.kind)) next.delete(k.kind);
                else next.add(k.kind);
                setHidden(next);
              }}
              className={`border px-2 py-1 font-mono text-[0.66rem] tracking-[0.06em] uppercase ${
                hidden.has(k.kind)
                  ? "border-line text-faint line-through"
                  : "border-line-2 text-ink-2"
              }`}
            >
              {k.glyph} {k.label}
            </button>
          ))}
          <div className="ml-auto flex border border-line-2" role="tablist" aria-label="View">
            {(["graph", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`px-2.5 py-1 font-mono text-[0.66rem] uppercase ${view === v ? "bg-ink text-paper" : "text-muted"}`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        {view === "graph" ? (
          <div className="relative overflow-hidden border border-line bg-card/70">
            <svg
              viewBox={`0 0 ${data.width} ${data.height}`}
              className="block h-auto w-full"
              role="group"
              aria-label={`Knowledge graph: ${data.nodes.length} records, ${data.edges.length} links. Use the list view for a text version.`}
              onClick={(e) => e.target === e.currentTarget && select(null)}
            >
              <g aria-hidden>
                {data.edges.map((e, i) => {
                  const a = byCode.get(e.source);
                  const b = byCode.get(e.target);
                  if (!a || !b) return null;
                  const lit = selected && (e.source === selected || e.target === selected);
                  const dim = isDim(e.source) || isDim(e.target);
                  return (
                    <line
                      key={i}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={
                        e.relation === "contradicts"
                          ? "var(--color-alert)"
                          : lit
                            ? "var(--color-signal)"
                            : "var(--color-line-2)"
                      }
                      strokeWidth={lit ? 1.6 : 1}
                      strokeDasharray={e.status !== "accepted" ? "4 4" : undefined}
                      opacity={dim && !lit ? 0.25 : 1}
                    />
                  );
                })}
              </g>
              {data.nodes.map((n, i) => {
                const dim = isDim(n.code);
                const active = selected === n.code;
                return (
                  <motion.g
                    key={n.code}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: Math.min(0.6, i * 0.015) }}
                    transform={`translate(${n.x} ${n.y})`}
                    tabIndex={0}
                    role="button"
                    aria-pressed={active}
                    aria-label={`${n.code} ${n.kind}: ${data.records[n.code].title}${n.status !== "accepted" ? ` (${n.status})` : ""}`}
                    onClick={() => select(active ? null : n.code)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        select(active ? null : n.code);
                      }
                    }}
                    className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-signal"
                  >
                    <Shape node={n} active={active} dim={dim} />
                    <text
                      y={-15 - Math.min(6, n.weight * 1.2)}
                      textAnchor="middle"
                      className="font-mono"
                      fontSize={n.kind === "concept" ? 11.5 : 10}
                      fill={active ? "var(--color-signal-ink)" : "var(--color-ink-2)"}
                      opacity={dim ? 0.25 : n.status === "accepted" ? 1 : 0.7}
                      style={{ paintOrder: "stroke", stroke: "var(--color-card)", strokeWidth: 4 }}
                    >
                      {n.kind === "concept" ? n.label : n.code}
                    </text>
                  </motion.g>
                );
              })}
            </svg>
            {data.nodes.length === 0 && (
              <div className="absolute inset-0 grid place-items-center p-8 text-center">
                <p className="max-w-sm text-sm text-muted">
                  No records yet. Concepts and hypotheses appear here as sessions run; proposals are
                  drawn dashed until accepted.
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-3 py-2 font-mono text-[0.62rem] tracking-[0.06em] text-muted uppercase">
              <span>── accepted</span>
              <span>- - proposed / deferred</span>
              <span className="text-alert">── contradicts</span>
              <span className="ml-auto text-faint">
                Layout: force-directed, computed from stored relations
              </span>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {listed.map((n) => (
              <li key={n.code}>
                <button
                  type="button"
                  onClick={() => select(n.code)}
                  aria-pressed={selected === n.code}
                  className={`flex w-full items-baseline gap-3 py-2 text-left ${selected === n.code ? "bg-signal-soft/40" : "hover:bg-card"}`}
                >
                  <span className="w-16 shrink-0 font-mono text-[0.7rem] text-muted">{n.code}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {data.records[n.code].title}
                  </span>
                  <span className="shrink-0 font-mono text-[0.66rem] text-faint">
                    {n.weight} links
                  </span>
                  <ReviewToken status={n.status} />
                </button>
              </li>
            ))}
            {listed.length === 0 && <li className="py-3 text-sm text-muted">Nothing matches.</li>}
          </ul>
        )}
      </div>

      <aside aria-label="Inspector" className="space-y-6 xl:sticky xl:top-6 xl:self-start">
        {!record ? (
          <div className="border border-line bg-card p-4">
            <h2 className="label text-ink-2">Inspector</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Select a record to see what it says, where it came from, every version, and what it
              connects to.
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 font-mono text-xs">
              {KINDS.map((k) => (
                <div key={k.kind}>
                  <dt className="label">{k.label}</dt>
                  <dd className="mt-0.5 text-ink tabular">
                    {data.nodes.filter((n) => n.kind === k.kind).length}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <>
            <ul className="border border-line bg-card px-4">
              <RecordRow record={record} mode="manage" />
            </ul>
            {record.hypothesis && (
              <div className="flex items-center gap-3">
                <span className="label">Confidence</span>
                <Confidence value={record.hypothesis.confidence} />
              </div>
            )}

            <section>
              <h3 className="label">Links</h3>
              <ul className="mt-2 space-y-1.5">
                {data.edges
                  .filter((e) => e.source === selected || e.target === selected)
                  .map((e, i) => {
                    const other = e.source === selected ? e.target : e.source;
                    return (
                      <li
                        key={i}
                        className="flex flex-wrap items-baseline gap-2 text-xs text-muted"
                      >
                        <span className="font-mono">{e.source === selected ? "→" : "←"}</span>
                        <span className="italic">{e.relation}</span>
                        <button type="button" onClick={() => select(other)} className="text-left">
                          <RefTag code={other} />
                        </button>
                        {e.status !== "accepted" && <Token tone="warn">{e.status}</Token>}
                      </li>
                    );
                  })}
                {!neighbours.get(selected!)?.size && (
                  <li className="text-xs text-muted">Not linked to anything yet.</li>
                )}
              </ul>
            </section>

            {record.kind === "hypothesis" && data.versions[record.code] && (
              <section>
                <h3 className="label">Versions</h3>
                <ol className="mt-2 space-y-2 border-l border-line pl-3">
                  {data.versions[record.code].map((v) => (
                    <li key={v.code} className={v.code === record.code ? "text-ink" : "text-muted"}>
                      <p className="flex flex-wrap items-center gap-2 font-mono text-[0.68rem]">
                        v{v.hypothesis!.version} <RefTag code={v.code} />{" "}
                        {v.hypothesis!.confidence.toFixed(2)} · {v.hypothesis!.stance} ·{" "}
                        {v.hypothesis!.lifecycle}
                        <ReviewToken status={v.status} />
                      </p>
                      <p className="mt-0.5 text-xs leading-snug">{v.title}</p>
                      {v.hypothesis!.note && v.hypothesis!.version > 1 && (
                        <p className="mt-0.5 text-xs text-muted italic">∵ {v.hypothesis!.note}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section>
              <h3 className="label">∵ Provenance</h3>
              <ol className="mt-2 space-y-1.5">
                {record.reflectionId && (
                  <li className="text-xs text-muted">
                    Proposed by{" "}
                    <RefTag code={`R-${String(record.reflectionId).padStart(3, "0")}`} />
                    {record.sessionId && (
                      <>
                        {" "}
                        in <RefTag code={`S-${String(record.sessionId).padStart(3, "0")}`} />
                      </>
                    )}
                  </li>
                )}
                {(data.provenance[record.code] ?? []).map((e) => (
                  <li key={e.id} className="text-xs leading-snug text-muted">
                    <span className="font-mono text-faint">{stamp(e.created_at)}</span>{" "}
                    <span className="font-mono uppercase">{eventMeta(e.type).label}</span> ·{" "}
                    {e.actor === "researcher" ? "human" : e.actor}
                  </li>
                ))}
                {record.origin === "founding" && (
                  <li className="text-xs text-muted">
                    Founding question, seeded at initialization.
                  </li>
                )}
              </ol>
              <Link
                href="/log"
                className="mt-2 inline-block font-mono text-[0.66rem] text-muted uppercase hover:text-ink"
              >
                Full log →
              </Link>
            </section>
          </>
        )}
      </aside>
    </div>
  );
}
