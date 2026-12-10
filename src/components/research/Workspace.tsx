"use client";

import { useState, useTransition } from "react";

import { RefTag } from "@/components/ui/RefTag";
import { ReviewToken, Token } from "@/components/ui/Token";
import type { ContextItem } from "@/lib/lab/retrieval";
import type { JobRow } from "@/lib/lab/types";
import type { RecordView } from "@/lib/lab/views";

import { Notebook, type TimelineEntry } from "./Notebook";
import { isActiveJob, unresolved, useJobs } from "./useJobs";

const LEGEND: { mark: React.ReactNode; label: string; text: string }[] = [
  {
    mark: <span className="font-display text-base text-ink">Aa</span>,
    label: "Asked",
    text: "The researcher's words, in serif.",
  },
  {
    mark: <span className="text-sm text-ink">Aa</span>,
    label: "Said",
    text: "What the model wrote. Its claims are its own, not facts.",
  },
  {
    mark: <span className="font-mono text-[0.7rem] text-muted">∵</span>,
    label: "Remembered",
    text: "Accepted records retrieved into the answer's context.",
  },
  {
    mark: <span className="font-mono text-[0.7rem] text-muted">↺</span>,
    label: "Inferred",
    text: "A reflection: a second model call reading the exchange.",
  },
  {
    mark: <span className="font-mono text-[0.7rem] text-signal-ink">◆</span>,
    label: "Hypothesis",
    text: "A claim under test, with a confidence and versions.",
  },
  {
    mark: <Token tone="warn">Pending</Token>,
    label: "",
    text: "Proposed. Not retrieved until a researcher accepts it.",
  },
  {
    mark: <Token tone="live">Accepted</Token>,
    label: "",
    text: "In memory. The agent can draw on it.",
  },
  {
    mark: <Token>None</Token>,
    label: "Sourced",
    text: "No external source tools are connected yet. Nothing here is cited from outside the lab.",
  },
];

export function Workspace({
  sessionId,
  timeline,
  context,
  lastContext,
  artifacts,
  canRun,
  canConsolidate,
  jobs: initialJobs,
}: {
  sessionId: number;
  timeline: TimelineEntry[];
  context: Record<string, RecordView>;
  lastContext: string[];
  artifacts: RecordView[];
  canRun: { ok: boolean; reason: string | null };
  canConsolidate: boolean;
  /** This session's recent jobs, newest first. */
  jobs: JobRow[];
}) {
  const [live, setLive] = useState<ContextItem[] | null>(null);
  const [pending, start] = useTransition();
  const [requestError, setRequestError] = useState<string | null>(null);
  const { jobs, track, retry } = useJobs(initialJobs);

  // Latest reflection job per answer; the latest consolidation for the aside.
  const jobsByMessage: Record<number, JobRow> = {};
  for (const j of [...jobs].reverse())
    if (j.kind === "reflection" && j.message_id) jobsByMessage[j.message_id] = j;
  const consolidation = jobs.find((j) => j.kind === "consolidation");
  const consolidating = consolidation !== undefined && isActiveJob(consolidation);
  const consolidationFailed = consolidation ? unresolved([consolidation])[0] : undefined;

  const consolidate = () =>
    start(async () => {
      setRequestError(null);
      const res = await fetch(`/api/sessions/${sessionId}/consolidate`, { method: "POST" }).catch(
        () => null,
      );
      const data = (await res?.json().catch(() => ({}))) as { error?: string; job?: JobRow };
      if (!res?.ok || !data.job) setRequestError(data.error ?? "Couldn't start consolidation.");
      else track(data.job);
    });

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,46rem)_minmax(16rem,1fr)] xl:gap-12">
      <Notebook
        sessionId={sessionId}
        timeline={timeline}
        context={context}
        canRun={canRun}
        onContext={setLive}
        jobsByMessage={jobsByMessage}
        onJob={track}
        onRetry={retry}
      />

      <aside
        className="space-y-8 xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:self-start xl:overflow-y-auto"
        aria-label="Session context"
      >
        <section>
          <h2 className="label flex items-center justify-between">
            <span>∵ Context {live ? "· live" : "· last answer"}</span>
            <span className="text-faint">{live ? live.length : lastContext.length}</span>
          </h2>
          {live ? (
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {live.map((c) => (
                <li key={c.ref} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <RefTag code={c.ref} />
                    <span
                      className="font-mono text-[0.66rem] text-muted tabular"
                      title="Lexical retrieval score (IDF-weighted term overlap)."
                    >
                      score {c.score.toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{c.text}</p>
                </li>
              ))}
              {live.length === 0 && (
                <li className="py-2 text-xs text-muted">
                  No accepted record matched. The agent answers without memory.
                </li>
              )}
            </ul>
          ) : lastContext.length ? (
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {lastContext.map((code) => (
                <li key={code} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <RefTag code={code} />
                    {context[code] ? (
                      <ReviewToken status={context[code].status} />
                    ) : (
                      <Token tone="alert">Deleted</Token>
                    )}
                  </div>
                  {context[code] && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">
                      {context[code].title}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Each answer is given the accepted records that best match the question. They appear
              here with their scores.
            </p>
          )}
        </section>

        <section>
          <h2 className="label flex items-center justify-between">
            <span>Artifacts this session</span>
            <span className="text-faint">{artifacts.length}</span>
          </h2>
          {artifacts.length ? (
            <ul className="mt-2 space-y-2">
              {artifacts.map((a) => (
                <li key={a.code} className="text-xs leading-relaxed text-ink-2">
                  <RefTag code={a.code} /> <span className="ml-1">{a.title}</span>
                  {a.origin && <span className="ml-1 text-faint">({a.origin})</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Select text in an answer and press “Save as artifact” to keep an observation, claim,
              conclusion, hypothesis, question or concept.
            </p>
          )}
        </section>

        <section className="border border-line bg-card p-3">
          <h2 className="label text-ink-2">03 Reflect</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Consolidation rereads the whole session against accepted memory and proposes revisions,
            links, contradictions and procedures. Nothing changes until you accept it.
          </p>
          <button
            type="button"
            onClick={consolidate}
            disabled={pending || consolidating || !canConsolidate}
            className="mt-3 w-full border border-ink px-3 py-1.5 text-sm text-ink transition-colors hover:bg-ink hover:text-paper disabled:opacity-40"
          >
            {consolidating || pending ? "Consolidating…" : "Consolidate session"}
          </button>
          {consolidating && (
            <p role="status" className="mt-2 text-xs text-muted">
              Running in the background. You can keep working; proposals appear below when it
              finishes.
            </p>
          )}
          {consolidation?.status === "completed" && consolidation.result && (
            <p role="status" className="mt-2 text-xs text-ink-2">
              {consolidation.result.created.length === 0
                ? "Last run proposed nothing new."
                : `Last run proposed ${consolidation.result.created.length} change${consolidation.result.created.length === 1 ? "" : "s"}. Review below.`}
            </p>
          )}
          {consolidationFailed && (
            <div role="alert" className="mt-2 text-xs text-warn">
              <p>
                Consolidation {consolidationFailed.status === "timed_out" ? "timed out" : "failed"}:{" "}
                {consolidationFailed.error}
              </p>
              <button
                type="button"
                className="mt-1 font-mono text-ink underline underline-offset-2"
                onClick={() =>
                  start(async () => setRequestError(await retry(consolidationFailed.id)))
                }
              >
                Retry
              </button>
            </div>
          )}
          {requestError && (
            <p role="alert" className="mt-2 text-xs text-alert">
              {requestError}
            </p>
          )}
        </section>

        <section>
          <h2 className="label">Legend</h2>
          <dl className="mt-2 space-y-2">
            {LEGEND.map((l, i) => (
              <div key={i} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-2">
                <dt className="flex flex-wrap items-baseline gap-1.5">
                  {l.mark}
                  {l.label && (
                    <span className="font-mono text-[0.62rem] text-muted uppercase">{l.label}</span>
                  )}
                </dt>
                <dd className="text-xs leading-snug text-muted">{l.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </aside>
    </div>
  );
}
