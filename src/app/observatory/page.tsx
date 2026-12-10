import type { Metadata } from "next";

import { RunEvaluation } from "@/components/observatory/RunEvaluation";
import { meter, pad, stamp } from "@/components/ui/format";
import { Empty, PageHeader, SectionLabel } from "@/components/ui/Primitives";
import { RefTag } from "@/components/ui/RefTag";
import { Token } from "@/components/ui/Token";
import { METRICS, SUITE } from "@/lib/lab/evaluation";
import { getObservatory } from "@/lib/lab/metrics";
import { getDb } from "@/lib/lab/store";

export const metadata: Metadata = { title: "Development Observatory" };

const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toFixed(2));

function delta(now: number | null | undefined, base: number | null | undefined) {
  if (now == null || base == null) return null;
  const d = now - base;
  if (Math.abs(d) < 0.005) return <span className="text-muted">±0.00</span>;
  return (
    <span className={d > 0 ? "text-live" : "text-alert"}>
      {d > 0 ? "+" : ""}
      {d.toFixed(2)}
    </span>
  );
}

/** ▁▂▃▅▇ over a series; blank where there is no data. */
function spark(values: number[]) {
  const bars = "▁▂▃▄▅▆▇█";
  const max = Math.max(...values, 0);
  if (max === 0) return values.map(() => "▁").join("");
  return values.map((v) => bars[Math.round((v / max) * (bars.length - 1))]).join("");
}

export default async function ObservatoryPage() {
  const obs = await getObservatory(await getDb());
  const { latest, baseline, runs, sessions } = obs;
  const probes =
    (
      latest?.details as
        { probes?: { code: string; probe: string; rank: number | null }[] } | undefined
    )?.probes ?? [];
  const misses = probes.filter((p) => p.rank === null || p.rank > 5);
  const unsupported =
    (latest?.details as { unsupported?: { message: string; codes: string[] }[] } | undefined)
      ?.unsupported ?? [];

  return (
    <div className="space-y-14">
      <PageHeader
        code="04 / 04 :: Develop"
        title="Development Observatory"
        lede="What would count as development, defined before it is measured. Every number below has a formula and comes from stored records or a stored evaluation run. There is no intelligence score."
        aside={<RunEvaluation first={runs.length === 0} />}
      />

      <section className="space-y-5">
        <SectionLabel
          index="01"
          aside={latest ? `${SUITE} run ${latest.id} · ${stamp(latest.created_at)}` : "live counts"}
        >
          Indicators
        </SectionLabel>
        <ul className="grid gap-px border border-line bg-line md:grid-cols-2 xl:grid-cols-3">
          {obs.indicators.map((i) => (
            <li key={i.key} className="flex flex-col bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[0.95rem] font-medium text-ink">{i.label}</h3>
                {i.status === "no_data" ? (
                  <Token>No data</Token>
                ) : (
                  <Token tone="live">Measured</Token>
                )}
              </div>
              <p className="mt-3 font-mono text-4xl tracking-tight text-ink tabular">{i.display}</p>
              {i.value !== null && i.key !== "self_correction" && (
                <p aria-hidden className="mt-1 font-mono text-xs text-signal">
                  {meter(i.value, 20)}
                </p>
              )}
              <p className="mt-3 text-sm leading-relaxed text-muted">{i.definition}</p>
              <dl className="mt-auto space-y-1 border-t border-line pt-3 font-mono text-[0.68rem] text-muted">
                <div className="flex gap-2">
                  <dt className="text-faint">::</dt>
                  <dd>{i.formula}</dd>
                </div>
                {i.numerator !== null && i.denominator !== null && (
                  <div className="flex gap-2">
                    <dt className="text-faint">=</dt>
                    <dd className="tabular">
                      {i.numerator} ÷ {i.denominator}
                    </dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="text-faint">∵</dt>
                  <dd>{i.source}</dd>
                </div>
              </dl>
            </li>
          ))}
          {obs.unmeasured.map((u) => (
            <li key={u.label} className="flex flex-col bg-paper-2/60 p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[0.95rem] font-medium text-muted">{u.label}</h3>
                <Token>Not measured</Token>
              </div>
              <p className="mt-3 font-mono text-4xl text-faint">—</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">{u.reason}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-5">
        <SectionLabel index="02" aside={`${runs.length} run${runs.length === 1 ? "" : "s"}`}>
          Evaluation runs · {SUITE}
        </SectionLabel>
        {runs.length === 0 ? (
          <Empty ascii={"> run memory-v1\n  [ PENDING ] no baseline"}>
            No runs yet. The first run becomes the baseline; later runs are compared to it.
          </Empty>
        ) : (
          <div className="overflow-x-auto border-y border-line">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="label py-2 pr-4 font-normal">Run</th>
                  {METRICS.map((m) => (
                    <th
                      key={m.key}
                      className="label py-2 pr-4 font-normal"
                      title={`${m.definition} (${m.formula})`}
                    >
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-mono text-xs tabular">
                {[...runs].reverse().map((r) => (
                  <tr key={r.id} className="border-b border-line/70">
                    <td className="py-2 pr-4 whitespace-nowrap text-muted">
                      #{pad(r.id)} {r.id === baseline?.id && <Token tone="signal">Baseline</Token>}
                      <span className="block text-[0.65rem] text-faint">{stamp(r.created_at)}</span>
                    </td>
                    {METRICS.map((m) => (
                      <td key={m.key} className="py-2 pr-4 text-ink">
                        {fmt(r.metrics[m.key])}{" "}
                        {r.id !== baseline?.id && (
                          <span className="text-[0.65rem]">
                            {delta(r.metrics[m.key], baseline?.metrics[m.key])}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {latest && (
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <h3 className="label">Retrieval misses in run #{pad(latest.id)}</h3>
              {misses.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  {probes.length
                    ? "Every probe found its record in the top five."
                    : "No accepted records to probe."}
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {misses.slice(0, 12).map((m) => (
                    <li
                      key={m.code}
                      className="flex flex-wrap items-baseline gap-2 text-xs text-muted"
                    >
                      <RefTag code={m.code} /> probe “{m.probe}” →{" "}
                      {m.rank ? `rank ${m.rank}` : "not found"}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="label">Citations outside the given context</h3>
              {unsupported.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  None. Every cited code was in the context the answer was given.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {unsupported.slice(0, 12).map((u) => (
                    <li
                      key={u.message}
                      className="flex flex-wrap items-baseline gap-2 text-xs text-muted"
                    >
                      <RefTag code={u.message} /> cited {u.codes.join(", ")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="space-y-5">
        <SectionLabel index="03" aside={`${sessions.length} sessions`}>
          Trajectory by session
        </SectionLabel>
        {sessions.length === 0 ? (
          <Empty>No sessions yet.</Empty>
        ) : (
          <>
            <div className="grid gap-6 font-mono text-xs md:grid-cols-3">
              {(
                [
                  ["Records recalled per answer", sessions.map((s) => s.contextPerAnswer)],
                  ["Proposals accepted", sessions.map((s) => s.accepted)],
                  ["Proposals rejected", sessions.map((s) => s.rejected)],
                ] as const
              ).map(([label, series]) => (
                <div key={label}>
                  <p className="label">{label}</p>
                  <p
                    aria-label={`${label}: ${series.map((v) => v.toFixed(1)).join(", ")}`}
                    className="mt-2 text-2xl tracking-[0.1em] text-signal"
                  >
                    {spark([...series])}
                  </p>
                  <p className="mt-1 text-faint">
                    S-{pad(sessions[0].sessionId)} → S-{pad(sessions.at(-1)!.sessionId)}
                  </p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto border-y border-line">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-line">
                    {[
                      "Session",
                      "Answers",
                      "Recalled / answer",
                      "Accepted",
                      "Rejected",
                      "Pending",
                    ].map((h) => (
                      <th key={h} className="label py-2 pr-4 font-normal">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="font-mono text-xs tabular">
                  {sessions.map((s) => (
                    <tr key={s.sessionId} className="border-b border-line/70">
                      <td className="max-w-[18rem] truncate py-2 pr-4">
                        <RefTag code={`S-${pad(s.sessionId)}`} />{" "}
                        <span className="ml-1 font-sans text-ink-2">{s.title}</span>
                      </td>
                      <td className="py-2 pr-4">{s.answers}</td>
                      <td className="py-2 pr-4">{s.contextPerAnswer.toFixed(1)}</td>
                      <td className="py-2 pr-4 text-live">{s.accepted}</td>
                      <td className="py-2 pr-4 text-alert">{s.rejected}</td>
                      <td className="py-2 pr-4 text-warn">{s.pending}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="max-w-3xl text-xs leading-relaxed text-muted">
          These describe the memory system and the review process. A rising acceptance rate can mean
          better proposals or a less critical reviewer; read the numbers with the log open. See
          docs/evaluation.md for what each suite measures and what it cannot.
        </p>
      </section>
    </div>
  );
}
