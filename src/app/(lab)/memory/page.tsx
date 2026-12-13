import type { Metadata } from "next";
import Link from "next/link";

import { RecordRow } from "@/components/review/RecordRow";
import { AsOfForm, HeldRow } from "@/components/ui/AsOf";
import { ago, pad, stamp } from "@/components/ui/format";
import { Empty, PageHeader, SectionLabel } from "@/components/ui/Primitives";
import { RefTag } from "@/components/ui/RefTag";
import { Token } from "@/components/ui/Token";
import { asOfValue, beliefsAt, parseAsOf } from "@/lib/lab/beliefs";
import { ref } from "@/lib/lab/refs";
import {
  listAllHypotheses,
  listClaims,
  listConcepts,
  listContradictions,
  listProcedures,
  listQuestions,
  listReflections,
  listSelfModel,
  listSessions,
} from "@/lib/lab/repo";
import { getDb } from "@/lib/lab/store";
import {
  claimView,
  conceptView,
  contradictionView,
  hypothesisView,
  procedureView,
  questionView,
  reviewQueue,
  selfView,
} from "@/lib/lab/views";

export const metadata: Metadata = { title: "Memory & Reflection" };

const VIEWS = [
  { key: "review", label: "Review", note: "Proposals waiting for a decision" },
  { key: "episodic", label: "Episodic", note: "What happened: sessions and exchanges" },
  {
    key: "semantic",
    label: "Semantic",
    note: "What is held: concepts, hypotheses, questions, artifacts",
  },
  { key: "procedural", label: "Procedural", note: "How to investigate: learned methods" },
  { key: "self", label: "Self-model", note: "What the agent may say about itself" },
  { key: "reflections", label: "Reflections", note: "Every reflection, with its raw output" },
] as const;
type View = (typeof VIEWS)[number]["key"];

type Props = { searchParams: Promise<{ view?: string; show?: string; asOf?: string }> };

export default async function MemoryPage({ searchParams }: Props) {
  const sp = await searchParams;
  const view: View = VIEWS.some((v) => v.key === sp.view) ? (sp.view as View) : "review";
  const showRejected = sp.show === "all";
  const db = await getDb();
  const scope = showRejected ? "all" : "visible";
  const asOf = view === "semantic" ? parseAsOf(sp.asOf) : null;

  return (
    <div className="space-y-10">
      <PageHeader
        code="03 / 04 :: Reflect"
        title="Memory & Reflection"
        lede="Memory here is records in a database, retrieved into the model's context. It is not training: the model's weights never change. What the agent can recall is exactly what a researcher accepted."
      />

      <nav aria-label="Memory views" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {VIEWS.map((v, i) => (
          <Link
            key={v.key}
            href={`/memory?view=${v.key}`}
            aria-current={view === v.key ? "page" : undefined}
            title={v.note}
            className={`shrink-0 border px-3 py-1.5 font-mono text-[0.68rem] tracking-[0.08em] uppercase ${
              view === v.key
                ? "border-ink bg-ink text-paper"
                : "border-line-2 text-muted hover:text-ink"
            }`}
          >
            <span className={view === v.key ? "text-paper/60" : "text-faint"}>{pad(i + 1, 2)}</span>{" "}
            {v.label}
          </Link>
        ))}
      </nav>
      <p className="-mt-6 text-sm text-muted">{VIEWS.find((v) => v.key === view)!.note}.</p>

      {view === "review" && <Review db={db} />}
      {view === "episodic" && <Episodic db={db} />}
      {view === "semantic" && (
        <AsOfForm
          action="/memory"
          value={asOf ? asOfValue(asOf) : null}
          hidden={{ view: "semantic" }}
          max={asOfValue(new Date())}
        />
      )}
      {view === "semantic" && asOf && <Held db={db} at={asOf} />}
      {view === "semantic" && !asOf && (
        <Semantic db={db} scope={scope} showRejected={showRejected} />
      )}
      {view === "procedural" && <Procedural db={db} scope={scope} />}
      {view === "self" && <Self db={db} scope={scope} />}
      {view === "reflections" && <Reflections db={db} />}
    </div>
  );
}

type Db = Awaited<ReturnType<typeof getDb>>;

async function Review({ db }: { db: Db }) {
  const [pending, deferred] = await Promise.all([
    reviewQueue(db, ["proposed"]),
    reviewQueue(db, ["deferred"]),
  ]);
  return (
    <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <section className="space-y-4">
        <SectionLabel
          index="01"
          aside={
            <Token tone={pending.length ? "warn" : "live"}>
              {pending.length ? `${pending.length} pending` : "clear"}
            </Token>
          }
        >
          Review queue
        </SectionLabel>
        {pending.length === 0 ? (
          <Empty ascii={"↺ ── ✓\n[ CLEAR ]"}>
            Nothing waiting. Proposals appear here after each answer and each consolidation.
          </Empty>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {pending.map((r) => (
              <RecordRow key={`${r.code}-${r.subject}`} record={r} />
            ))}
          </ul>
        )}
        {deferred.length > 0 && (
          <>
            <SectionLabel index="02" aside={deferred.length}>
              Deferred
            </SectionLabel>
            <ul className="divide-y divide-line border-y border-line">
              {deferred.map((r) => (
                <RecordRow key={r.code} record={r} />
              ))}
            </ul>
          </>
        )}
      </section>
      <aside className="space-y-3 text-sm leading-relaxed text-muted xl:sticky xl:top-6 xl:self-start">
        <h2 className="label text-ink-2">How review works</h2>
        <p>
          <strong className="font-medium text-ink">Accept</strong> puts a record into memory. From
          the next answer on, the agent can retrieve it.
        </p>
        <p>
          <strong className="font-medium text-ink">Edit</strong> rewrites it in your words, then
          accepts it. The original text stays in the log.
        </p>
        <p>
          <strong className="font-medium text-ink">Reject</strong> keeps it out of memory for good,
          along with links that depend on it. It stays visible here and in the log.
        </p>
        <p>
          <strong className="font-medium text-ink">Defer</strong> parks it. Deferred records are not
          retrieved.
        </p>
        <p>A proposed hypothesis revision replaces the current version only when accepted.</p>
      </aside>
    </div>
  );
}

async function Episodic({ db }: { db: Db }) {
  const sessions = await listSessions(db, { limit: 200 });
  if (!sessions.length) return <Empty ascii={"§ [ PENDING ]"}>No sessions yet.</Empty>;
  return (
    <ol className="relative space-y-0 border-l border-line pl-6">
      {sessions.map((s) => (
        <li key={s.id} className="relative py-4">
          <span aria-hidden className="absolute top-6 -left-[1.6rem] size-2 bg-ink" />
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <RefTag code={`S-${pad(s.id)}`} />
            <Link
              href={`/research/${s.id}`}
              className="text-[0.95rem] text-ink hover:text-signal-ink"
            >
              {s.title}
            </Link>
            <span className="font-mono text-[0.68rem] text-muted">
              {stamp(s.created_at)} · active {ago(s.updated_at)}
            </span>
          </div>
          <p className="mt-1 font-mono text-[0.7rem] text-muted tabular">
            {s.message_count} messages · {s.reflection_count} reflections
          </p>
          {s.last_summary && (
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">{s.last_summary}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

async function Semantic({
  db,
  scope,
  showRejected,
}: {
  db: Db;
  scope: "all" | "visible";
  showRejected: boolean;
}) {
  const [concepts, hypotheses, questions, claims, contradictions] = await Promise.all([
    listConcepts(db, scope),
    listAllHypotheses(db),
    listQuestions(db, undefined, scope),
    listClaims(db, { scope }),
    listContradictions(db, scope),
  ]);
  const byId = new Map(hypotheses.map((h) => [h.id, h]));
  const lineages = new Map<number, typeof hypotheses>();
  for (const h of hypotheses) {
    if (!showRejected && h.review_status === "rejected") continue;
    lineages.set(h.lineage_id, [...(lineages.get(h.lineage_id) ?? []), h]);
  }
  const groups: { label: string; items: ReturnType<typeof conceptView>[]; empty: string }[] = [
    {
      label: "Artifacts (observations, claims, conclusions)",
      items: claims.map(claimView),
      empty: "Nothing saved yet.",
    },
    { label: "Concepts", items: concepts.map(conceptView), empty: "No concepts yet." },
    {
      label: "Questions",
      items: questions.map((q) => ({
        ...questionView(q),
        status: q.review_status,
        subject: "record" as const,
      })),
      empty: "",
    },
    {
      label: "Contradictions",
      items: contradictions.map(contradictionView),
      empty: "None flagged.",
    },
  ];

  return (
    <div className="space-y-12">
      <p className="text-sm">
        <Link
          href={showRejected ? "/memory?view=semantic" : "/memory?view=semantic&show=all"}
          className="text-muted underline decoration-line-2 underline-offset-2 hover:text-ink"
        >
          {showRejected ? "Hide rejected records" : "Show rejected records too"}
        </Link>
      </p>
      <section className="space-y-4">
        <SectionLabel index="01" aside={`${lineages.size} lines`}>
          Hypotheses, with every version
        </SectionLabel>
        {lineages.size === 0 ? (
          <Empty>No hypotheses yet.</Empty>
        ) : (
          <ul className="space-y-6">
            {[...lineages.values()].map((versions) => (
              <li key={versions[0].lineage_id} className="border border-line bg-card/60 px-4">
                <ul className="divide-y divide-line">
                  {versions.map((h) => (
                    <RecordRow
                      key={h.id}
                      record={hypothesisView(h, h.supersedes_id ? byId.get(h.supersedes_id) : null)}
                      mode="manage"
                    />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
      {groups.map((g, i) => (
        <section key={g.label} className="space-y-4">
          <SectionLabel index={pad(i + 2, 2)} aside={g.items.length}>
            {g.label}
          </SectionLabel>
          {g.items.length === 0 ? (
            <Empty>{g.empty}</Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {g.items.map((r) => (
                <RecordRow key={r.code} record={r} mode="manage" />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** Semantic memory as it stood at the end of a past day (ADR 0006). */
async function Held({ db, at }: { db: Db; at: Date }) {
  const b = await beliefsAt(db, at);
  const sections = [
    {
      label: "Hypotheses",
      empty: "No hypotheses were held.",
      items: b.hypotheses.map((h) => ({
        code: ref("hypothesis", h.id),
        title: h.statement,
        detail: `v${h.version} · confidence ${Math.round(h.confidence * 100)}% · ${h.stance}`,
        from: h.accepted_at!,
        until: h.superseded_at,
      })),
    },
    {
      label: "Artifacts (observations, claims, conclusions)",
      empty: "No artifacts were held.",
      items: b.claims.map((k) => ({
        code: ref("claim", k.id),
        title: k.statement,
        detail: k.kind,
        from: k.accepted_at!,
        until: k.superseded_at,
      })),
    },
    {
      label: "Concepts",
      empty: "No concepts were held.",
      items: b.concepts.map((c) => ({
        code: ref("concept", c.id),
        title: c.name,
        detail: c.description || null,
        from: c.accepted_at!,
        until: c.superseded_at,
      })),
    },
  ];
  return (
    <div className="space-y-12">
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        What was in accepted memory at the end of {asOfValue(at)} (UTC): the concepts, hypotheses
        and artifacts the agent could have retrieved then. Each one shows the period it was held.
        Records are shown as they read now; an accepted hypothesis is never edited, so its text is
        the text that was held. Questions, contradictions, procedures and the self-model have no
        dates yet and are left out.
      </p>
      {sections.map((sec, i) => (
        <section key={sec.label} className="space-y-4">
          <SectionLabel index={pad(i + 1, 2)} aside={sec.items.length}>
            {sec.label}
          </SectionLabel>
          {sec.items.length === 0 ? (
            <Empty>{sec.empty}</Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {sec.items.map((r) => (
                <HeldRow key={r.code} {...r} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

async function Procedural({ db, scope }: { db: Db; scope: "all" | "visible" }) {
  const procedures = await listProcedures(db, scope);
  if (!procedures.length) {
    return (
      <Empty ascii={"→ → →  [ PENDING ]"}>
        No procedures yet. Consolidation can propose a method that worked, such as “ask for a
        counterexample before raising confidence”. Accepted procedures are retrieved like any other
        record.
      </Empty>
    );
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {procedures.map((p) => (
        <RecordRow key={p.id} record={procedureView(p)} mode="manage" />
      ))}
    </ul>
  );
}

async function Self({ db, scope }: { db: Db; scope: "all" | "visible" }) {
  const entries = await listSelfModel(db, scope);
  const kinds = ["capability", "limitation", "assumption", "interest", "change"] as const;
  return (
    <div className="space-y-10">
      <p className="max-w-2xl text-sm leading-relaxed text-muted">
        The self-model is a set of statements the agent is allowed to make about itself. The system
        entries are written by people and describe the architecture honestly. Reflection can propose
        more; none takes effect without review.
      </p>
      {kinds.map((k, i) => {
        const items = entries.filter((e) => e.kind === k);
        if (!items.length) return null;
        return (
          <section key={k} className="space-y-3">
            <SectionLabel index={pad(i + 1, 2)} aside={items.length}>
              {k === "capability"
                ? "Capabilities"
                : k === "limitation"
                  ? "Limitations"
                  : k === "assumption"
                    ? "Assumptions"
                    : k === "interest"
                      ? "Interests"
                      : "Changes"}
            </SectionLabel>
            <ul className="divide-y divide-line border-y border-line">
              {items.map((e) => (
                <RecordRow key={e.id} record={selfView(e)} mode="manage" />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

async function Reflections({ db }: { db: Db }) {
  const reflections = await listReflections(db, { limit: 100 });
  if (!reflections.length)
    return <Empty ascii={"↺  [ PENDING ]"}>No reflections yet. One runs after every answer.</Empty>;
  return (
    <ul className="space-y-4">
      {reflections.map((r) => {
        const code = `R-${pad(r.id)}`;
        return (
          <li
            key={r.id}
            id={code}
            className="scroll-mt-24 border border-dashed border-line-2 bg-paper-2/40 p-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono text-[0.7rem] tracking-[0.1em] text-signal-ink uppercase">
                ↺ {r.kind} {code}
              </span>
              {r.session_id && <RefTag code={`S-${pad(r.session_id)}`} />}
              {r.message_id && <RefTag code={`M-${pad(r.message_id)}`} />}
              <span className="ml-auto font-mono text-[0.66rem] text-muted">
                {r.provider}/{r.model} · {stamp(r.created_at)}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{r.summary}</p>
            <details className="mt-2">
              <summary className="cursor-pointer font-mono text-[0.66rem] tracking-[0.08em] text-muted uppercase hover:text-ink">
                Raw output
              </summary>
              <pre className="mt-2 max-h-96 overflow-auto border border-line bg-card p-3 font-mono text-[0.7rem] leading-relaxed">
                {JSON.stringify(r.output, null, 2)}
              </pre>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
