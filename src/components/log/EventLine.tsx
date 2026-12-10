import { stamp, time } from "@/components/ui/format";
import { RefTag } from "@/components/ui/RefTag";
import { Token, type TokenTone } from "@/components/ui/Token";
import type { EventRow } from "@/lib/lab/types";

/** Glyph, plain label and tone per event type. Unknown types still render. */
const META: Record<string, { glyph: string; label: string; tone: TokenTone }> = {
  "lab.initialized": { glyph: "+", label: "Initialized", tone: "muted" },
  "session.started": { glyph: "§", label: "Session", tone: "ink" },
  "session.renamed": { glyph: "§", label: "Renamed", tone: "muted" },
  "response.saved": { glyph: ">", label: "Response", tone: "ink" },
  "response.failed": { glyph: "!", label: "Failed", tone: "alert" },
  "response.stopped": { glyph: "■", label: "Stopped", tone: "warn" },
  "reflection.extraction": { glyph: "↺", label: "Reflection", tone: "signal" },
  "reflection.consolidation": { glyph: "↺", label: "Consolidation", tone: "signal" },
  "reflection.failed": { glyph: "!", label: "Reflection failed", tone: "alert" },
  "job.failed": { glyph: "!", label: "Job failed", tone: "alert" },
  "job.timed_out": { glyph: "!", label: "Job timed out", tone: "alert" },
  "job.retried": { glyph: "↺", label: "Retried", tone: "muted" },
  "concept.proposed": { glyph: "●", label: "Concept", tone: "muted" },
  "hypothesis.proposed": { glyph: "◆", label: "Hypothesis", tone: "muted" },
  "hypothesis.revision_proposed": { glyph: "◆", label: "Revision proposed", tone: "muted" },
  "hypothesis.revised": { glyph: "◆", label: "Revised", tone: "signal" },
  "question.proposed": { glyph: "?", label: "Question", tone: "muted" },
  "question.resolution_proposed": { glyph: "?", label: "Resolution proposed", tone: "muted" },
  "question.resolved": { glyph: "∴", label: "Resolved", tone: "live" },
  "contradiction.proposed": { glyph: "×", label: "Contradiction", tone: "alert" },
  "connection.proposed": { glyph: "─", label: "Connection", tone: "muted" },
  "procedure.proposed": { glyph: "→", label: "Procedure", tone: "muted" },
  "self_model.proposed": { glyph: "∗", label: "Self-model", tone: "muted" },
  "review.accepted": { glyph: "✓", label: "Accepted", tone: "live" },
  "review.rejected": { glyph: "-", label: "Rejected", tone: "alert" },
  "review.deferred": { glyph: "~", label: "Deferred", tone: "muted" },
  "record.edited": { glyph: "✎", label: "Edited", tone: "ink" },
  "record.deleted": { glyph: "-", label: "Deleted", tone: "alert" },
  "artifact.saved": { glyph: "∵", label: "Saved", tone: "live" },
  "evaluation.run": { glyph: "::", label: "Evaluation", tone: "signal" },
};

export function eventMeta(type: string) {
  return META[type] ?? { glyph: "·", label: type, tone: "muted" as TokenTone };
}

const ACTOR: Record<EventRow["actor"], { label: string; tone: TokenTone }> = {
  researcher: { label: "Human", tone: "ink" },
  agent: { label: "Agent", tone: "signal" },
  system: { label: "System", tone: "muted" },
};

function Delta({ data }: { data: EventRow["data"] }) {
  const c = data?.confidence;
  if (!Array.isArray(c) || typeof c[0] !== "number" || typeof c[1] !== "number") return null;
  const d = c[1] - c[0];
  return (
    <span
      className={`font-mono text-[0.7rem] tabular ${d < 0 ? "text-alert" : d > 0 ? "text-live" : "text-muted"}`}
    >
      {c[0].toFixed(2)}→{c[1].toFixed(2)}
    </span>
  );
}

export function EventLine({ event, compact = false }: { event: EventRow; compact?: boolean }) {
  const meta = eventMeta(event.type);
  const actor = ACTOR[event.actor] ?? ACTOR.system;
  return (
    <li
      id={`E-${event.id}`}
      className={`grid items-baseline gap-x-3 border-b border-line/70 py-2 ${
        compact
          ? "grid-cols-[3.5rem_1fr]"
          : "grid-cols-[3.5rem_1fr] sm:grid-cols-[3.5rem_4.5rem_8.5rem_1fr]"
      }`}
    >
      <time
        dateTime={event.created_at}
        title={stamp(event.created_at)}
        className="font-mono text-[0.7rem] text-faint tabular"
      >
        {time(event.created_at).slice(0, 5)}
      </time>
      {!compact && (
        <span className="hidden sm:block">
          <Token tone={actor.tone}>{actor.label}</Token>
        </span>
      )}
      {!compact && (
        <span
          className={`hidden truncate font-mono text-[0.7rem] tracking-[0.06em] uppercase sm:block ${toneText(meta.tone)}`}
        >
          <span aria-hidden className="mr-1.5">
            {meta.glyph}
          </span>
          {meta.label}
        </span>
      )}
      <span className="min-w-0 text-[0.85rem] leading-snug text-ink-2">
        {compact && (
          <span aria-hidden className={`mr-2 font-mono text-[0.7rem] ${toneText(meta.tone)}`}>
            {meta.glyph}
          </span>
        )}
        {!compact && (
          <span className="mr-2 font-mono text-[0.7rem] text-muted uppercase sm:hidden">
            {meta.label} ·
          </span>
        )}
        <span className="break-words">{event.summary}</span>
        <span className="ml-2 inline-flex flex-wrap items-baseline gap-2">
          <Delta data={event.data} />
          {event.ref && <RefTag code={event.ref} />}
        </span>
      </span>
    </li>
  );
}

function toneText(t: TokenTone) {
  return {
    ink: "text-ink",
    muted: "text-muted",
    signal: "text-signal-ink",
    live: "text-live",
    warn: "text-warn",
    alert: "text-alert",
  }[t];
}
