import type { Metadata } from "next";
import Link from "next/link";

import { NewSession } from "@/components/research/NewSession";
import { ago, pad } from "@/components/ui/format";
import { Empty, PageHeader, SectionLabel } from "@/components/ui/Primitives";
import { listQuestions, listSessions } from "@/lib/lab/repo";
import { getDb } from "@/lib/lab/store";

export const metadata: Metadata = { title: "Research" };

type Props = { searchParams: Promise<{ focus?: string; q?: string }> };

export default async function ResearchPage({ searchParams }: Props) {
  const { focus, q } = await searchParams;
  const db = await getDb();
  const [sessions, questions] = await Promise.all([
    listSessions(db, { q, limit: 100 }),
    listQuestions(db, "open", "accepted"),
  ]);
  const focusId = focus && Number.isInteger(Number(focus)) ? Number(focus) : null;

  return (
    <div className="space-y-12">
      <PageHeader
        code="02 / 04 :: Investigate"
        title="Research"
        lede="A session is one line of inquiry. The agent answers with whatever accepted memory matches; after each answer it reflects, and proposes what the lab should keep."
      />

      <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="space-y-5">
          <SectionLabel index="01">Open a session</SectionLabel>
          <NewSession
            questions={questions.map((x) => ({ id: x.id, text: x.text, origin: x.origin }))}
            focus={focusId}
          />
        </section>

        <section className="space-y-5">
          <SectionLabel index="02" aside={`${sessions.length}${q ? " found" : ""}`}>
            Sessions
          </SectionLabel>
          <form role="search" className="flex gap-2">
            <label htmlFor="session-search" className="sr-only">
              Search sessions
            </label>
            <input
              id="session-search"
              name="q"
              defaultValue={q ?? ""}
              placeholder="Search titles, questions and transcripts"
              className="min-w-0 flex-1 border border-line-2 bg-card px-3 py-1.5 text-sm outline-none focus:border-signal"
            />
            <button
              type="submit"
              className="border border-line-2 px-3 py-1.5 text-sm text-ink hover:border-ink"
            >
              Search
            </button>
            {q && (
              <Link href="/research" className="px-2 py-1.5 text-sm text-muted hover:text-ink">
                Clear
              </Link>
            )}
          </form>
          {sessions.length === 0 ? (
            <Empty ascii={q ? `> find "${q}"\n  0 results` : "§  [ PENDING ]"}>
              {q
                ? "No session mentions that. Try a shorter phrase."
                : "No sessions yet. Open one from a founding question."}
            </Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {sessions.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/research/${s.id}`}
                    className="block py-3 transition-colors hover:bg-card"
                  >
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-xs text-faint tabular">S-{pad(s.id)}</span>
                      <span className="min-w-0 flex-1 truncate text-[0.95rem] text-ink">
                        {s.title}
                      </span>
                      <span className="shrink-0 font-mono text-[0.68rem] text-muted tabular">
                        {ago(s.updated_at)}
                      </span>
                    </div>
                    <div className="mt-1 pl-14 text-sm text-muted">
                      <span className="font-mono text-[0.68rem] tabular">
                        {s.message_count} messages · {s.reflection_count} reflections
                      </span>
                      {s.last_summary && <p className="mt-0.5 line-clamp-1">{s.last_summary}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
