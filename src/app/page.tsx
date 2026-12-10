import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { AsciiNetwork } from "@/components/AsciiNetwork";
import { EventLine } from "@/components/log/EventLine";
import { modelLabel, persistenceLabel } from "@/components/shell/labels";
import { ago, pad } from "@/components/ui/format";
import { Confidence, Empty, Panel, SectionLabel } from "@/components/ui/Primitives";
import { RefTag } from "@/components/ui/RefTag";
import { Token } from "@/components/ui/Token";
import { drawNetwork } from "@/lib/lab/ascii";
import { getObservatory } from "@/lib/lab/metrics";
import { ref } from "@/lib/lab/refs";
import {
  listConcepts,
  listCurrentHypotheses,
  listEvents,
  listQuestions,
  listRelations,
  listSessions,
} from "@/lib/lab/repo";
import { getLabStatus } from "@/lib/lab/status";
import { getDb } from "@/lib/lab/store";

export default async function OverviewPage() {
  const db = await getDb();
  const [status, sessions, hypotheses, questions, events, concepts, relations, obs] =
    await Promise.all([
      getLabStatus(),
      listSessions(db, { limit: 5 }),
      listCurrentHypotheses(db, "accepted"),
      listQuestions(db, undefined, "accepted"),
      listEvents(db, 10),
      listConcepts(db, "accepted"),
      listRelations(db, "accepted"),
      getObservatory(db),
    ]);
  const s = status.stats;
  const founding = questions.filter((q) => q.origin === "founding");
  const m = modelLabel(status.model);
  const p = persistenceLabel(status.persistence);
  const lastEvent = events[0];

  const hasKnowledge = concepts.length > 0;
  const art = drawNetwork(
    hasKnowledge
      ? concepts.map((c) => ({ ref: ref("concept", c.id), weight: c.mentions }))
      : founding.map((q) => ({ ref: ref("question", q.id), weight: 1 })),
    relations.map((r) => ({ source: r.source_ref, target: r.target_ref })),
  );

  const readouts: { label: string; value: React.ReactNode; hint: string }[] = [
    {
      label: "Agent",
      value: <Token tone={m.tone}>{m.text}</Token>,
      hint: `${status.model.label}: ${status.model.model}`,
    },
    { label: "Memory", value: <Token tone={p.tone}>{p.text}</Token>, hint: p.hint },
    { label: "Sessions", value: pad(s.sessions), hint: "Research sessions opened." },
    {
      label: "Accepted records",
      value: pad(s.concepts + s.hypotheses + s.openQuestions + s.claims + s.procedures),
      hint: "Concepts, current hypotheses, open questions, artifacts and procedures the agent can retrieve.",
    },
    {
      label: "Pending review",
      value: <span className={s.pending ? "text-warn" : undefined}>{pad(s.pending)}</span>,
      hint: "Model proposals waiting for a decision. Not retrieved until accepted.",
    },
    {
      label: "Last event",
      value: lastEvent ? ago(lastEvent.created_at) : "—",
      hint: lastEvent?.summary ?? "Nothing recorded yet.",
    },
  ];

  return (
    <div className="space-y-14">
      <header className="grid gap-8 border-b border-line pb-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] xl:items-end">
        <div>
          <p className="label text-signal-ink">01 / 04 :: Observe</p>
          <h1 className="mt-4 max-w-xl text-[2.4rem] leading-[1.02] font-semibold tracking-[-0.03em] text-ink sm:text-5xl">
            An experiment in intelligence, memory, and discovery.
          </h1>
          <p className="mt-5 max-w-lg text-[0.975rem] leading-relaxed text-muted">
            A researcher and an agent investigate questions together. The agent proposes what to
            remember; the researcher decides what it keeps. Everything it knows has a source you can
            open.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/research"
              className="inline-flex items-center gap-2 bg-ink px-4 py-2.5 text-sm text-paper transition-colors hover:bg-signal-ink"
            >
              Start a session <ArrowRight size={15} strokeWidth={1.75} />
            </Link>
            {s.pending > 0 && (
              <Link
                href="/memory?view=review"
                className="inline-flex items-center gap-2 border border-line-2 px-4 py-2.5 text-sm text-ink transition-colors hover:border-ink"
              >
                Review {s.pending} proposal{s.pending === 1 ? "" : "s"}
              </Link>
            )}
          </div>
        </div>
        <Panel className="p-4">
          <AsciiNetwork
            art={art}
            caption={
              hasKnowledge
                ? `Fig. 1 — Accepted knowledge: ${concepts.length} concepts, ${relations.length} relations. Drawn from the database.`
                : "Fig. 1 — No accepted knowledge yet. Shown: the six founding questions the lab starts from."
            }
          />
        </Panel>
      </header>

      <section aria-label="Instrument panel">
        <dl className="grid grid-cols-2 border-t border-l border-line sm:grid-cols-3 xl:grid-cols-6">
          {readouts.map((r) => (
            <div
              key={r.label}
              title={r.hint}
              className="border-r border-b border-line bg-card/70 px-4 py-3"
            >
              <dt className="label">{r.label}</dt>
              <dd className="mt-1.5 font-mono text-lg text-ink tabular">{r.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-6">
        <SectionLabel index="01" aside={`${founding.length} open`}>
          Founding questions
        </SectionLabel>
        <ol className="grid gap-px border border-line bg-line md:grid-cols-2">
          {founding.map((q, i) => (
            <li key={q.id} className="group flex flex-col justify-between gap-4 bg-card p-5">
              <div className="flex gap-4">
                <span className="font-mono text-xs text-faint tabular">{pad(i + 1, 2)}</span>
                <p className="font-display text-[1.45rem] leading-snug text-ink">{q.text}</p>
              </div>
              <div className="flex items-center justify-between pl-8">
                <RefTag code={ref("question", q.id)} />
                <Link
                  href={`/research?focus=${q.id}`}
                  className="inline-flex items-center gap-1.5 font-mono text-[0.7rem] tracking-[0.08em] text-muted uppercase transition-colors group-hover:text-signal-ink"
                >
                  Investigate <ArrowRight size={13} strokeWidth={1.75} />
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-14 xl:grid-cols-2">
        <section className="space-y-5">
          <SectionLabel
            index="02"
            aside={
              <Link href="/research" className="hover:text-ink">
                All →
              </Link>
            }
          >
            Recent sessions
          </SectionLabel>
          {sessions.length === 0 ? (
            <Empty ascii={"§ ── ── ──  [ PENDING ]"}>
              No sessions yet. Pick a founding question above, or bring your own.
            </Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {sessions.map((x) => (
                <li key={x.id}>
                  <Link
                    href={`/research/${x.id}`}
                    className="grid grid-cols-[auto_1fr_auto] items-baseline gap-4 py-3 hover:bg-card"
                  >
                    <span className="font-mono text-xs text-faint tabular">S-{pad(x.id)}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[0.95rem] text-ink">{x.title}</span>
                      {x.last_summary && (
                        <span className="mt-0.5 block truncate text-sm text-muted">
                          {x.last_summary}
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[0.7rem] text-muted tabular">
                      {x.message_count} msg · {ago(x.updated_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-5">
          <SectionLabel index="03" aside={`${hypotheses.length} current`}>
            Hypotheses under test
          </SectionLabel>
          {hypotheses.length === 0 ? (
            <Empty ascii={"◆ ?  ──>  ◆ v2"}>
              No accepted hypotheses. They appear once you accept one the agent proposed, or save
              your own.
            </Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {hypotheses.slice(0, 6).map((h) => (
                <li
                  key={h.id}
                  className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-baseline sm:gap-4"
                >
                  <p className="text-[0.95rem] leading-snug text-ink">
                    <RefTag code={ref("hypothesis", h.id)} />{" "}
                    <span className="ml-1">{h.statement}</span>
                  </p>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[0.7rem] text-muted">v{h.version}</span>
                    <Confidence value={h.confidence} width={8} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-5">
          <SectionLabel
            index="04"
            aside={
              <Link href="/log" className="hover:text-ink">
                Full log →
              </Link>
            }
          >
            Research log
          </SectionLabel>
          <ul>
            {events.map((e) => (
              <EventLine key={e.id} event={e} compact />
            ))}
          </ul>
        </section>

        <section className="space-y-5">
          <SectionLabel
            index="05"
            aside={
              <Link href="/observatory" className="hover:text-ink">
                Observatory →
              </Link>
            }
          >
            Development indicators
          </SectionLabel>
          <dl className="divide-y divide-line border-y border-line">
            {obs.indicators.map((i) => (
              <div
                key={i.key}
                className="grid grid-cols-[1fr_auto] items-baseline gap-4 py-2.5"
                title={i.definition}
              >
                <dt className="text-sm text-ink-2">
                  {i.label}
                  <span className="ml-2 font-mono text-[0.68rem] text-faint">{i.formula}</span>
                </dt>
                <dd className="font-mono text-sm text-ink tabular">
                  {i.status === "no_data" ? <Token>No data</Token> : i.display}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-relaxed text-muted">
            Counts and ratios over stored records. They describe how knowledge is organized, not how
            intelligent the agent is. Definitions are on the Observatory.
          </p>
        </section>
      </div>
    </div>
  );
}
