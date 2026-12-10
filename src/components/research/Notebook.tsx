"use client";

import { Square } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { saveArtifact } from "@/components/review/api";
import { ReflectionCard } from "@/components/review/ReflectionCard";
import { stamp } from "@/components/ui/format";
import { RefTag } from "@/components/ui/RefTag";
import { Token } from "@/components/ui/Token";
import type { TurnEvent } from "@/lib/lab/events";
import type { ContextItem } from "@/lib/lab/retrieval";
import type { JobRow, MessageRow, ReflectionRow } from "@/lib/lab/types";
import type { RecordView } from "@/lib/lab/views";

import { AgentProse } from "./AgentProse";
import { isActiveJob } from "./useJobs";

export type TimelineEntry =
  | { type: "message"; message: MessageRow }
  | {
      type: "reflection";
      reflection: Pick<
        ReflectionRow,
        "id" | "kind" | "summary" | "model" | "provider" | "created_at" | "output" | "message_id"
      >;
      proposals: RecordView[];
      connections: string[];
    };

type Phase = "retrieving" | "responding" | "reflecting" | "saved" | "stopped" | "failed";

interface Live {
  question: string;
  context: ContextItem[] | null;
  answer: string;
  phase: Phase;
  error: string | null;
}

const PHASES: { key: Phase; label: string }[] = [
  { key: "retrieving", label: "Retrieve" },
  { key: "responding", label: "Respond" },
  { key: "reflecting", label: "Reflect" },
  { key: "saved", label: "Saved" },
];

const ARTIFACT_KINDS = [
  "observation",
  "claim",
  "conclusion",
  "hypothesis",
  "question",
  "concept",
] as const;

function Marker({ who, code, meta }: { who: "human" | "agent"; code: string; meta?: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 font-mono text-[0.66rem] tracking-[0.1em] uppercase">
      <span className={who === "human" ? "text-ink" : "text-signal-ink"}>
        {who === "human" ? "> Researcher" : ":: Agent 01"}
      </span>
      <span className="text-faint">{code}</span>
      {meta && <span className="tracking-normal text-faint normal-case">{meta}</span>}
    </p>
  );
}

function SaveArtifact({
  sessionId,
  messageId,
  getSelection,
}: {
  sessionId: number;
  messageId: number;
  getSelection: () => string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof ARTIFACT_KINDS)[number]>("observation");
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setText(getSelection());
          setMsg(null);
          setOpen(true);
        }}
        className="font-mono text-[0.66rem] tracking-[0.08em] text-muted uppercase hover:text-ink"
        title="Save a passage from this answer as a research artifact. Select text first to prefill it."
      >
        ∵ Save as artifact
      </button>
    );
  }
  return (
    <form
      className="mt-2 w-full space-y-2 border border-line bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveArtifact(sessionId, { kind, text, messageId, origin: "agent" });
          if (!res.ok) setMsg(res.error);
          else {
            setOpen(false);
            router.refresh();
          }
        });
      }}
    >
      <div className="flex flex-wrap gap-1">
        {ARTIFACT_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            aria-pressed={kind === k}
            className={`border px-2 py-0.5 font-mono text-[0.66rem] uppercase ${
              kind === k
                ? "border-ink bg-ink text-paper"
                : "border-line-2 text-muted hover:text-ink"
            }`}
          >
            {k}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        required
        placeholder="What should the lab keep? Select text in the answer first to prefill this."
        className="w-full resize-y border border-line-2 bg-paper px-2.5 py-2 text-sm outline-none focus:border-signal"
      />
      <p className="text-xs text-muted">
        Saved artifacts are accepted immediately and cite this answer as their source.
      </p>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="bg-ink px-3 py-1 text-xs text-paper disabled:opacity-40"
        >
          Save {kind}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="px-2 py-1 text-xs text-muted hover:text-ink"
        >
          Cancel
        </button>
        {msg && <span className="text-xs text-alert">{msg}</span>}
      </div>
    </form>
  );
}

/** Where the reflection on an answer stands, when it isn't a card yet. */
function ReflectionJob({
  job,
  onRetry,
}: {
  job: JobRow;
  onRetry?: (jobId: number) => Promise<string | null>;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (isActiveJob(job)) {
    return (
      <p
        role="status"
        className="mt-4 border border-dashed border-line-2 px-4 py-3 font-mono text-xs text-signal-ink"
      >
        ↺ Answer saved. Reflecting on the exchange in a separate call
        {job.status === "queued" ? " (queued)" : ""}…
      </p>
    );
  }
  if (job.status !== "failed" && job.status !== "timed_out") return null;
  return (
    <div role="alert" className="mt-4 border-l-2 border-warn pl-3 text-sm text-warn">
      <p>
        The answer was saved, but reflection {job.status === "timed_out" ? "timed out" : "failed"}:{" "}
        {job.error}
      </p>
      {onRetry && (
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setError(await onRetry(job.id)))}
          className="mt-1.5 font-mono text-xs text-ink underline underline-offset-2 disabled:opacity-50"
        >
          {pending ? "Retrying…" : "Retry reflection"}
        </button>
      )}
      {error && <p className="mt-1 text-xs text-alert">{error}</p>}
    </div>
  );
}

function AgentEntry({
  m,
  sessionId,
  context,
  job,
  onRetry,
}: {
  m: MessageRow;
  sessionId: number;
  context: Record<string, RecordView>;
  job?: JobRow;
  onRetry?: (jobId: number) => Promise<string | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const getSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !ref.current?.contains(sel.anchorNode)) return "";
    return sel.toString().trim();
  };
  const code = `M-${String(m.id).padStart(3, "0")}`;
  return (
    <article id={code} className="scroll-mt-24">
      <Marker who="agent" code={code} meta={`${m.model ?? ""} · ${stamp(m.created_at)}`} />
      {m.stop_reason === "stopped" && (
        <p className="mt-2">
          <Token tone="warn">Stopped by researcher · partial</Token>
        </p>
      )}
      {m.stop_reason === "max_tokens" && (
        <p className="mt-2">
          <Token tone="warn">Cut off at the length limit</Token>
        </p>
      )}
      <div ref={ref} className="mt-2">
        <AgentProse>{m.content}</AgentProse>
      </div>
      {job && <ReflectionJob job={job} onRetry={onRetry} />}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-2">
        <span className="font-mono text-[0.66rem] tracking-[0.08em] text-muted uppercase">
          ∵ Recalled
        </span>
        {m.context_refs.length ? (
          m.context_refs.map((c) => <RefTag key={c} code={c} title={context[c]?.title} />)
        ) : (
          <span className="text-xs text-muted">Nothing. Answered without memory.</span>
        )}
        <span className="ml-auto">
          <SaveArtifact sessionId={sessionId} messageId={m.id} getSelection={getSelection} />
        </span>
      </div>
    </article>
  );
}

function HumanEntry({ text, code, when }: { text: string; code: string; when?: string }) {
  return (
    <article id={code} className="scroll-mt-24">
      <Marker who="human" code={code} meta={when ? stamp(when) : undefined} />
      <p className="mt-2 font-display text-[1.6rem] leading-[1.25] whitespace-pre-wrap text-ink">
        {text}
      </p>
    </article>
  );
}

export function Notebook({
  sessionId,
  timeline,
  context,
  canRun,
  onContext,
  jobsByMessage = {},
  onJob,
  onRetry,
}: {
  sessionId: number;
  timeline: TimelineEntry[];
  context: Record<string, RecordView>;
  canRun: { ok: boolean; reason: string | null };
  onContext?: (items: ContextItem[] | null) => void;
  /** Latest reflection job for each agent message, if any. */
  jobsByMessage?: Record<number, JobRow>;
  onJob?: (job: JobRow) => void;
  onRetry?: (jobId: number) => Promise<string | null>;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState<Live | null>(null);
  const [, startRefresh] = useTransition();
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const busy =
    live !== null &&
    (live.phase === "retrieving" || live.phase === "responding" || live.phase === "reflecting");

  useEffect(() => {
    if (live) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [live?.phase, live]);

  async function send() {
    const question = draft.trim();
    if (!question || busy) return;
    setDraft("");
    const ctrl = new AbortController();
    abort.current = ctrl;
    let state: Live = {
      question,
      context: null,
      answer: "",
      phase: "retrieving",
      error: null,
    };
    const update = (patch: Partial<Live>) => {
      state = { ...state, ...patch };
      setLive(state);
    };
    update({});
    try {
      const res = await fetch(`/api/sessions/${sessionId}/turns`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: question }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        update({ phase: "failed", error: data.error ?? `Request failed (${res.status}).` });
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as TurnEvent;
          if (e.type === "context") {
            update({ context: e.items, phase: "responding" });
            onContext?.(e.items);
          } else if (e.type === "delta") update({ answer: state.answer + e.text });
          else if (e.type === "reflection.queued") {
            update({ phase: "reflecting" });
            onJob?.(e.job);
          } else if (e.type === "error") update({ phase: "failed", error: e.error });
          else if (e.type === "done" && state.phase !== "failed") update({ phase: "saved" });
        }
      }
    } catch {
      if (ctrl.signal.aborted) update({ phase: "stopped" });
      else
        update({
          phase: "failed",
          error: "The connection dropped. Your question was saved; the log shows what happened.",
        });
    } finally {
      abort.current = null;
      if (state.phase === "saved" || state.phase === "stopped") {
        // Give the server a beat to finish writing a stopped turn, then swap
        // the live entry for the stored one in a single render.
        setTimeout(
          () =>
            startRefresh(() => {
              router.refresh();
              setLive(null);
            }),
          state.phase === "stopped" ? 400 : 0,
        );
      } else {
        startRefresh(() => router.refresh());
      }
    }
  }

  let human = 0;
  return (
    <div>
      <ol className="space-y-9">
        {timeline.map((entry) => {
          if (entry.type === "message") {
            const m = entry.message;
            const code = `M-${String(m.id).padStart(3, "0")}`;
            if (m.role === "user") human++;
            return (
              <li key={code}>
                {m.role === "user" ? (
                  <HumanEntry text={m.content} code={code} when={m.created_at} />
                ) : (
                  <AgentEntry
                    m={m}
                    sessionId={sessionId}
                    context={context}
                    job={jobsByMessage[m.id]}
                    onRetry={onRetry}
                  />
                )}
              </li>
            );
          }
          return (
            <li key={`R-${entry.reflection.id}`}>
              <ReflectionCard
                reflection={entry.reflection}
                proposals={entry.proposals}
                connections={entry.connections}
              />
            </li>
          );
        })}

        <AnimatePresence>
          {live && (
            <motion.li
              key="live"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-9"
            >
              <HumanEntry text={live.question} code="M-···" />
              <article aria-live="polite">
                <Marker who="agent" code="M-···" />
                <ol className="mt-2 flex flex-wrap gap-x-3 gap-y-1" aria-label="Progress">
                  {PHASES.map((p, i) => {
                    const at = PHASES.findIndex((x) => x.key === live.phase);
                    const state =
                      live.phase === "failed" || live.phase === "stopped"
                        ? i <= Math.max(at, 1)
                          ? "done"
                          : "off"
                        : i < at
                          ? "done"
                          : i === at
                            ? "now"
                            : "off";
                    return (
                      <li key={p.key}>
                        <Token
                          tone={state === "now" ? "signal" : state === "done" ? "ink" : "muted"}
                          className={state === "off" ? "opacity-40" : ""}
                        >
                          {String(i + 1).padStart(2, "0")} {p.label}
                        </Token>
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-3">
                  {live.answer ? (
                    <AgentProse streaming={live.phase === "responding"}>{live.answer}</AgentProse>
                  ) : live.phase === "responding" || live.phase === "retrieving" ? (
                    <p className="caret font-mono text-xs text-muted">
                      {live.phase === "retrieving"
                        ? "Searching accepted memory"
                        : `Thinking with ${live.context?.length ?? 0} records`}
                    </p>
                  ) : null}
                </div>
                {live.phase === "reflecting" && (
                  <p className="mt-4 border border-dashed border-line-2 px-4 py-3 font-mono text-xs text-signal-ink">
                    ↺ Answer saved. Reflecting on the exchange in a separate call…
                  </p>
                )}
                {live.phase === "stopped" && (
                  <p className="mt-3">
                    <Token tone="warn">Stopped · partial answer kept, no reflection</Token>
                  </p>
                )}
                {live.error && (
                  <p role="alert" className="mt-3 border-l-2 border-alert pl-3 text-sm text-alert">
                    {live.error}
                  </p>
                )}
              </article>
            </motion.li>
          )}
        </AnimatePresence>
      </ol>
      <div ref={end} />

      <form
        className="mt-10 border-t border-line bg-paper/95 pt-4 pb-4 backdrop-blur lg:sticky lg:bottom-0"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor="composer" className="label flex items-center gap-2">
          <span className="text-ink">&gt;</span>{" "}
          {human === 0 && !live ? "Open the investigation" : "Continue the investigation"}
        </label>
        <textarea
          id="composer"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void send();
            }
          }}
          rows={3}
          disabled={!canRun.ok}
          placeholder={
            canRun.ok ? "Ask, challenge an answer, or propose a hypothesis." : (canRun.reason ?? "")
          }
          className="mt-2 w-full resize-y border border-line-2 bg-card px-3 py-2.5 font-display text-xl leading-snug text-ink outline-none placeholder:font-sans placeholder:text-sm placeholder:text-faint focus:border-signal disabled:opacity-60"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {busy ? (
            <button
              type="button"
              onClick={() => abort.current?.abort()}
              className="inline-flex items-center gap-2 border border-alert/40 px-3 py-2 text-sm text-alert hover:bg-alert hover:text-paper"
            >
              <Square size={12} fill="currentColor" /> Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!draft.trim() || !canRun.ok}
              className="bg-ink px-4 py-2 text-sm text-paper transition-colors hover:bg-signal-ink disabled:opacity-40"
            >
              Send
            </button>
          )}
          <span className="font-mono text-[0.66rem] text-faint">
            ⌘↵ to send · The agent sees only accepted records.
          </span>
        </div>
      </form>
    </div>
  );
}
