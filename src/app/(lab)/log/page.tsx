import type { Metadata } from "next";
import Link from "next/link";

import { EventLine } from "@/components/log/EventLine";
import { day, pad } from "@/components/ui/format";
import { Empty, PageHeader } from "@/components/ui/Primitives";
import { rows } from "@/lib/lab/repo";
import { getDb } from "@/lib/lab/store";
import type { EventRow } from "@/lib/lab/types";

export const metadata: Metadata = { title: "Research Log" };

const FILTERS = {
  all: { label: "All", sql: "true" },
  decisions: {
    label: "Human decisions",
    sql: "(type like 'review.%' or type like 'record.%' or type = 'artifact.saved' or type = 'question.resolved' or type = 'hypothesis.revised' and actor = 'researcher')",
  },
  reflections: {
    label: "Reflections",
    sql: "(type like 'reflection.%' or type like '%.proposed' or type like '%_proposed')",
  },
  answers: { label: "Answers", sql: "type like 'response.%'" },
  failures: { label: "Failures", sql: "(type like '%.failed' or type = 'response.stopped')" },
  evaluations: { label: "Evaluations", sql: "type = 'evaluation.run'" },
} as const;

type Filter = keyof typeof FILTERS;
type Props = { searchParams: Promise<{ f?: string; session?: string; actor?: string }> };

export default async function LogPage({ searchParams }: Props) {
  const sp = await searchParams;
  const filter: Filter = sp.f && sp.f in FILTERS ? (sp.f as Filter) : "all";
  const session = sp.session && Number.isInteger(Number(sp.session)) ? Number(sp.session) : null;
  const actor =
    sp.actor === "researcher" || sp.actor === "agent" || sp.actor === "system" ? sp.actor : null;
  const db = await getDb();
  const events = await rows<EventRow>(
    db,
    `select * from events
     where ${FILTERS[filter].sql}
       and ($1::int is null or session_id = $1)
       and ($2::text is null or actor = $2)
     order by id desc limit 500`,
    [session, actor],
  );
  const counts = await rows<{ actor: string; n: number }>(
    db,
    `select actor, count(*)::int as n from events group by actor`,
  );
  const n = (a: string) => counts.find((c) => c.actor === a)?.n ?? 0;

  const groups: { day: string; events: EventRow[] }[] = [];
  for (const e of events) {
    const d = day(e.created_at);
    if (groups.at(-1)?.day !== d) groups.push({ day: d, events: [] });
    groups.at(-1)!.events.push(e);
  }

  const href = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const next = {
      f: filter === "all" ? null : filter,
      session: session ? String(session) : null,
      actor,
      ...patch,
    };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const q = p.toString();
    return q ? `/log?${q}` : "/log";
  };

  return (
    <div className="space-y-10">
      <PageHeader
        code="01 / 04 :: Observe"
        title="Research Log"
        lede="Every answer, reflection, proposal and human decision, in the order it happened. Nothing is summarized away; failures are logged as failures."
        aside={
          <dl className="grid grid-cols-3 gap-6 font-mono text-xs">
            {(["researcher", "agent", "system"] as const).map((a) => (
              <div key={a}>
                <dt className="label">{a === "researcher" ? "Human" : a}</dt>
                <dd className="mt-1 text-lg text-ink tabular">{pad(n(a))}</dd>
              </div>
            ))}
          </dl>
        }
      />

      <nav aria-label="Filter events" className="flex flex-wrap items-center gap-1.5">
        {(Object.keys(FILTERS) as Filter[]).map((k) => (
          <Link
            key={k}
            href={href({ f: k === "all" ? null : k })}
            aria-current={filter === k ? "page" : undefined}
            className={`border px-2.5 py-1 font-mono text-[0.66rem] tracking-[0.08em] uppercase ${
              filter === k
                ? "border-ink bg-ink text-paper"
                : "border-line-2 text-muted hover:text-ink"
            }`}
          >
            {FILTERS[k].label}
          </Link>
        ))}
        <span className="mx-2 h-4 w-px bg-line-2" aria-hidden />
        {(["researcher", "agent", "system"] as const).map((a) => (
          <Link
            key={a}
            href={href({ actor: actor === a ? null : a })}
            aria-current={actor === a ? "true" : undefined}
            className={`border px-2.5 py-1 font-mono text-[0.66rem] tracking-[0.08em] uppercase ${
              actor === a
                ? "border-signal text-signal-ink"
                : "border-line text-muted hover:text-ink"
            }`}
          >
            {a === "researcher" ? "Human" : a}
          </Link>
        ))}
        {session && (
          <Link
            href={href({ session: null })}
            className="ml-2 font-mono text-[0.66rem] text-signal-ink uppercase"
          >
            S-{pad(session)} ×
          </Link>
        )}
      </nav>

      {groups.length === 0 ? (
        <Empty ascii={"> log --filter\n  0 events"}>Nothing matches these filters.</Empty>
      ) : (
        groups.map((g) => (
          <section key={g.day} aria-label={g.day}>
            <h2 className="sticky top-0 z-10 flex items-center gap-3 bg-paper/95 py-2 backdrop-blur lg:top-0">
              <span className="label text-ink-2">{g.day}</span>
              <span aria-hidden className="h-px flex-1 bg-line" />
              <span className="label">{g.events.length} events</span>
            </h2>
            <ul>
              {g.events.map((e) => (
                <EventLine key={e.id} event={e} />
              ))}
            </ul>
          </section>
        ))
      )}
      {events.length === 500 && (
        <p className="text-xs text-muted">
          Showing the latest 500. Export the full history from the sidebar.
        </p>
      )}
    </div>
  );
}
