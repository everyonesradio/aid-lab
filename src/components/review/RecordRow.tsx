"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Confidence } from "@/components/ui/Primitives";
import { RefTag } from "@/components/ui/RefTag";
import { ReviewToken, Token } from "@/components/ui/Token";
import type { RecordView } from "@/lib/lab/views";

import { deleteRecord, editRecord, reviewRecord } from "./api";

const KIND: Record<string, string> = {
  concept: "Concept",
  hypothesis: "Hypothesis",
  question: "Question",
  contradiction: "Contradiction",
  procedure: "Procedure",
  self_model: "Self-model",
  claim: "Artifact",
};

function Button({
  children,
  onClick,
  tone = "ink",
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  tone?: "ink" | "accept" | "reject" | "quiet";
  disabled?: boolean;
}) {
  const cls = {
    ink: "border-line-2 text-ink hover:border-ink",
    accept: "border-live/40 text-live hover:bg-live hover:text-paper",
    reject: "border-alert/30 text-alert hover:bg-alert hover:text-paper",
    quiet: "border-transparent text-muted hover:text-ink",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`border px-2 py-1 font-mono text-[0.66rem] tracking-[0.08em] uppercase transition-colors disabled:opacity-40 ${cls}`}
    >
      {children}
    </button>
  );
}

function HypothesisDelta({ r }: { r: RecordView }) {
  const h = r.hypothesis!;
  if (!h.previous) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Confidence value={h.confidence} width={8} />
        <span className="font-mono text-[0.68rem] text-muted">
          v{h.version} · {h.stance} · from {h.source === "user" ? "researcher" : "agent"}
        </span>
      </div>
    );
  }
  const d = h.confidence - h.previous.confidence;
  const changed = h.previous.statement.trim() !== r.title.trim();
  return (
    <div className="mt-2 space-y-1.5 border-l border-line-2 pl-3 font-mono text-[0.7rem] text-muted">
      <p>
        {h.supersedes} v{h.version - 1} → v{h.version}
        {r.status === "proposed" && h.lifecycle === "candidate"
          ? " · replaces it only if accepted"
          : ""}
      </p>
      <p className="tabular">
        confidence {h.previous.confidence.toFixed(2)} →{" "}
        <span className={d < 0 ? "text-alert" : d > 0 ? "text-live" : ""}>
          {h.confidence.toFixed(2)}
        </span>
        {"  "}stance {h.previous.stance} → {h.stance}
      </p>
      {changed && (
        <p className="font-sans text-[0.8rem] text-muted">
          <span className="line-through decoration-faint">{h.previous.statement}</span>
        </p>
      )}
    </div>
  );
}

/**
 * A single record, with the decisions a researcher can make about it.
 * review: accept / edit / reject / defer. manage: edit / delete.
 */
export function RecordRow({
  record: r,
  mode = "review",
}: {
  record: RecordView;
  mode?: "review" | "manage";
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState({
    title: r.title,
    body: r.body ?? "",
    confidence: r.hypothesis?.confidence ?? 0.5,
    note: "",
  });

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Failed.");
      else {
        setEditing(false);
        router.refresh();
      }
    });

  const patch = () => {
    switch (r.kind) {
      case "concept":
        return { name: draft.title, description: draft.body };
      case "hypothesis":
        return {
          statement: draft.title,
          confidence: draft.confidence,
          note: draft.note || undefined,
        };
      case "procedure":
        return { title: draft.title, description: draft.body };
      case "contradiction":
        return { description: draft.title };
      case "claim":
        return { statement: draft.title };
      default:
        return { text: draft.title };
    }
  };

  const open = r.status === "proposed" || r.status === "deferred";
  const resolution = r.subject === "resolution";
  const hasBodyField = r.kind === "concept" || r.kind === "procedure";

  return (
    <motion.li
      layout="position"
      id={r.code}
      className={`group scroll-mt-24 py-3 ${r.status === "rejected" ? "opacity-55" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <RefTag code={r.code} />
        <span className="font-mono text-[0.66rem] tracking-[0.08em] text-muted uppercase">
          {resolution ? "Proposed resolution" : KIND[r.kind]}
          {r.origin ? ` · ${r.origin}` : ""}
        </span>
        <span className="ml-auto">
          {resolution ? <Token tone="warn">Pending</Token> : <ReviewToken status={r.status} />}
        </span>
      </div>

      {editing ? (
        <form
          className="mt-2 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => editRecord(r.code, patch()));
          }}
        >
          <label className="block">
            <span className="sr-only">Text</span>
            <textarea
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              rows={r.kind === "concept" ? 1 : 3}
              className="w-full resize-y border border-line-2 bg-card px-2.5 py-2 text-sm text-ink outline-none focus:border-signal"
            />
          </label>
          {hasBodyField && (
            <label className="block">
              <span className="label">Description</span>
              <textarea
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                rows={2}
                className="mt-1 w-full resize-y border border-line-2 bg-card px-2.5 py-2 text-sm text-ink outline-none focus:border-signal"
              />
            </label>
          )}
          {r.kind === "hypothesis" && (
            <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
              <label className="block">
                <span className="label">Confidence {draft.confidence.toFixed(2)}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.confidence}
                  onChange={(e) => setDraft({ ...draft, confidence: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--color-signal)]"
                />
              </label>
              {r.status === "accepted" && (
                <label className="block">
                  <span className="label">Why (kept with the new version)</span>
                  <input
                    value={draft.note}
                    onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                    className="mt-1 w-full border border-line-2 bg-card px-2.5 py-1.5 text-sm outline-none focus:border-signal"
                  />
                </label>
              )}
            </div>
          )}
          <p className="text-xs text-muted">
            {r.status === "accepted"
              ? r.kind === "hypothesis"
                ? "Saving creates a new version. The current one is kept as history."
                : "The edit is logged with the previous text."
              : "Saving accepts this record with your edits."}
          </p>
          <div className="flex gap-2">
            <Button
              onClick={() => run(() => editRecord(r.code, patch()))}
              tone="accept"
              disabled={pending}
            >
              Save
            </Button>
            <Button onClick={() => setEditing(false)} tone="quiet">
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p
            className={`mt-1.5 text-[0.92rem] leading-snug ${resolution ? "text-muted" : "text-ink"}`}
          >
            {r.title}
          </p>
          {r.body && (
            <p
              className={`mt-1 text-sm leading-relaxed ${resolution ? "border-l-2 border-warn/50 pl-3 text-ink" : "text-muted"}`}
            >
              {r.body}
            </p>
          )}
          {r.kind === "hypothesis" && r.hypothesis && <HypothesisDelta r={r} />}
        </>
      )}

      {!editing && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {mode === "review" && (open || resolution) && (
            <>
              <Button
                tone="accept"
                onClick={() => run(() => reviewRecord(r.code, "accept"))}
                disabled={pending}
              >
                Accept
              </Button>
              {!resolution && (
                <Button onClick={() => setEditing(true)} disabled={pending}>
                  Edit
                </Button>
              )}
              <Button
                tone="reject"
                onClick={() => run(() => reviewRecord(r.code, "reject"))}
                disabled={pending}
              >
                Reject
              </Button>
              {r.status !== "deferred" && (
                <Button
                  tone="quiet"
                  onClick={() => run(() => reviewRecord(r.code, "defer"))}
                  disabled={pending}
                >
                  Defer
                </Button>
              )}
            </>
          )}
          {mode === "manage" && (
            <>
              {r.status !== "rejected" &&
                !(r.kind === "hypothesis" && r.hypothesis?.lifecycle === "superseded") && (
                  <Button onClick={() => setEditing(true)} disabled={pending}>
                    Edit
                  </Button>
                )}
              {open && (
                <Button
                  tone="accept"
                  onClick={() => run(() => reviewRecord(r.code, "accept"))}
                  disabled={pending}
                >
                  Accept
                </Button>
              )}
              {confirmDelete ? (
                <>
                  <span className="font-mono text-[0.66rem] text-alert uppercase">
                    Delete {r.kind === "hypothesis" ? "every version" : "this record"} and its
                    links?
                  </span>
                  <Button
                    tone="reject"
                    onClick={() => run(() => deleteRecord(r.code))}
                    disabled={pending}
                  >
                    Delete
                  </Button>
                  <Button tone="quiet" onClick={() => setConfirmDelete(false)}>
                    Keep
                  </Button>
                </>
              ) : (
                <Button tone="quiet" onClick={() => setConfirmDelete(true)} disabled={pending}>
                  Delete
                </Button>
              )}
            </>
          )}
          {pending && (
            <span className="font-mono text-[0.66rem] text-muted uppercase">Saving…</span>
          )}
        </div>
      )}
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            className="mt-2 text-sm text-alert"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </motion.li>
  );
}
