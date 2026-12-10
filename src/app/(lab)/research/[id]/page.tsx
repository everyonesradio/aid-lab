import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SessionTitle } from "@/components/research/SessionTitle";
import type { TimelineEntry } from "@/components/research/Notebook";
import { Workspace } from "@/components/research/Workspace";
import { pad, stamp } from "@/components/ui/format";
import { RefTag } from "@/components/ui/RefTag";
import { Token } from "@/components/ui/Token";
import { getSession, listMessages, listReflections, listSessionEvents, rows } from "@/lib/lab/repo";
import { listSessionJobs } from "@/lib/lab/jobs";
import { getDb } from "@/lib/lab/store";
import type { RelationRow } from "@/lib/lab/types";
import { parseRef, ref } from "@/lib/lab/refs";
import { describeRefs, pendingResolutions, proposalsFor } from "@/lib/lab/views";
import { getProvider } from "@/lib/models";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return {};
  const s = await getSession(await getDb(), id);
  return { title: s ? `S-${pad(id)} ${s.title}` : "Session" };
}

export default async function SessionPage({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const session = await getSession(db, id);
  if (!session) notFound();

  const [messages, reflections, events, jobs] = await Promise.all([
    listMessages(db, id),
    listReflections(db, { sessionId: id }),
    listSessionEvents(db, id),
    listSessionJobs(db, id),
  ]);
  const proposals = await proposalsFor(
    db,
    reflections.map((r) => r.id),
  );
  const relations = reflections.length
    ? await rows<RelationRow>(
        db,
        `select * from relations where reflection_id = any($1::int[]) and review_status = 'proposed'`,
        [reflections.map((r) => r.id)],
      )
    : [];

  // Resolution proposals live on older questions; attach each to the
  // consolidation that made it, while it is still undecided.
  const open = new Map((await pendingResolutions(db)).map((q) => [q.code, q]));
  const resolutionsBy = new Map<number, typeof proposals>();
  for (const r of reflections) {
    if (r.kind !== "consolidation") continue;
    const out = r.output as { resolved_questions?: { question: string }[] };
    const codes = (out.resolved_questions ?? [])
      .map((q) => parseRef(q.question))
      .filter((p) => p?.kind === "question");
    resolutionsBy.set(
      r.id,
      codes.map((p) => open.get(ref("question", p!.id))).filter((v) => v !== undefined),
    );
  }

  const lastAgent = [...messages].reverse().find((m) => m.role === "agent");
  const artifactCodes = events
    .filter((e) => e.type === "artifact.saved" && e.ref)
    .map((e) => e.ref!);
  const refsToDescribe = [
    ...new Set([...messages.flatMap((m) => m.context_refs), ...artifactCodes]),
  ];
  const context = await describeRefs(db, refsToDescribe);

  const timeline: TimelineEntry[] = [];
  const byMessage = new Map<number, typeof reflections>();
  const loose: typeof reflections = [];
  for (const r of reflections) {
    if (r.message_id) byMessage.set(r.message_id, [...(byMessage.get(r.message_id) ?? []), r]);
    else loose.push(r);
  }
  const reflectionEntry = (r: (typeof reflections)[number]): TimelineEntry => {
    const own = proposals.filter((p) => p.reflectionId === r.id && p.subject === "record");
    const resolutions = resolutionsBy.get(r.id) ?? [];
    return {
      type: "reflection",
      reflection: r,
      proposals: [...own, ...resolutions],
      connections: relations
        .filter((x) => x.reflection_id === r.id)
        .map((x) => `${x.source_ref} ${x.relation} ${x.target_ref}`),
    };
  };
  const items: { at: string; entry: TimelineEntry }[] = [];
  for (const m of messages) {
    items.push({ at: m.created_at, entry: { type: "message", message: m } });
    for (const r of byMessage.get(m.id) ?? [])
      items.push({ at: r.created_at, entry: reflectionEntry(r) });
  }
  for (const r of loose) items.push({ at: r.created_at, entry: reflectionEntry(r) });
  items.sort((a, b) => a.at.localeCompare(b.at));
  timeline.push(...items.map((i) => i.entry));

  const info = getProvider().info;
  const canRun = info.configured
    ? { ok: true, reason: null }
    : {
        ok: false,
        reason: `No credentials for ${info.label}. Set ANTHROPIC_API_KEY to run sessions.`,
      };

  return (
    <div className="space-y-8">
      <header className="space-y-3 border-b border-line pb-6">
        <p className="label flex flex-wrap items-center gap-x-3 gap-y-1 text-signal-ink">
          <span>02 / 04 :: Investigate</span>
          <span className="text-faint">S-{pad(id)}</span>
          <span className="text-faint">opened {stamp(session.created_at)}</span>
          {info.simulated && <Token tone="warn">Simulated model</Token>}
        </p>
        <SessionTitle id={id} title={session.title} />
        {session.focus_question && (
          <p className="flex flex-wrap items-baseline gap-2 text-muted">
            <span className="label">Focus</span>
            {session.focus_question_id && <RefTag code={`Q-${pad(session.focus_question_id)}`} />}
            <span className="font-display text-xl text-ink-2">{session.focus_question}</span>
          </p>
        )}
        <p className="text-xs text-muted">
          {messages.length} messages · {reflections.length} reflections ·{" "}
          <Link
            href={`/log?session=${id}`}
            className="underline decoration-line-2 underline-offset-2 hover:text-ink"
          >
            session log
          </Link>
        </p>
      </header>

      <Workspace
        sessionId={id}
        timeline={timeline}
        context={context}
        lastContext={lastAgent?.context_refs ?? []}
        artifacts={artifactCodes.map((c) => context[c]).filter(Boolean)}
        canRun={canRun}
        canConsolidate={info.configured && messages.some((m) => m.role === "agent")}
        jobs={jobs}
      />
    </div>
  );
}
