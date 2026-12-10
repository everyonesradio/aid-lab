"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { stamp } from "@/components/ui/format";
import { Token } from "@/components/ui/Token";
import type { ReflectionRow } from "@/lib/lab/types";
import type { RecordView } from "@/lib/lab/views";

import { reviewReflection } from "./api";
import { RecordRow } from "./RecordRow";

/**
 * A reflection is the agent's reading of an exchange, made by a separate
 * model call after the answer. It is drawn apart from the answer (dashed
 * rule, ↺) so the two can never be mistaken for each other.
 */
export function ReflectionCard({
  reflection,
  proposals,
  connections,
}: {
  reflection: Pick<
    ReflectionRow,
    "id" | "kind" | "summary" | "model" | "provider" | "created_at" | "output"
  >;
  proposals: RecordView[];
  connections: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState(false);
  const open = proposals.filter(
    (p) => p.status === "proposed" || p.status === "deferred" || p.subject === "resolution",
  );
  const code = `R-${String(reflection.id).padStart(3, "0")}`;

  const all = (action: "accept" | "reject") =>
    start(async () => {
      setError(null);
      const res = await reviewReflection(reflection.id, action);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });

  return (
    <section
      id={code}
      aria-label={`Reflection ${code}`}
      className="scroll-mt-24 border border-dashed border-line-2 bg-paper-2/50 px-4 py-4 sm:px-5"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-mono text-[0.7rem] tracking-[0.1em] text-signal-ink uppercase">
          ↺ {reflection.kind === "consolidation" ? "Consolidation" : "Reflection"} {code}
        </span>
        <span className="font-mono text-[0.66rem] text-muted">
          {reflection.provider}/{reflection.model} · {stamp(reflection.created_at)}
        </span>
        <span className="ml-auto">
          {open.length ? (
            <Token tone="warn">{open.length} to review</Token>
          ) : (
            <Token tone="live">Reviewed</Token>
          )}
        </span>
      </header>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">{reflection.summary}</p>

      {proposals.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {proposals.map((p) => (
            <RecordRow key={`${p.code}-${p.subject}`} record={p} />
          ))}
        </ul>
      )}
      {connections.length > 0 && (
        <p className="mt-2 font-mono text-[0.68rem] leading-5 text-muted">
          Proposed links (accepted once both ends are): {connections.join(" · ")}
        </p>
      )}
      {proposals.length === 0 && connections.length === 0 && (
        <p className="mt-2 text-sm text-muted">Nothing new proposed.</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {open.length > 1 && (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => all("accept")}
              className="border border-live/40 px-2 py-1 font-mono text-[0.66rem] tracking-[0.08em] text-live uppercase hover:bg-live hover:text-paper disabled:opacity-40"
            >
              Accept all {open.length}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => all("reject")}
              className="border border-alert/30 px-2 py-1 font-mono text-[0.66rem] tracking-[0.08em] text-alert uppercase hover:bg-alert hover:text-paper disabled:opacity-40"
            >
              Reject all
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setRaw((v) => !v)}
          aria-expanded={raw}
          className="ml-auto font-mono text-[0.66rem] tracking-[0.08em] text-muted uppercase hover:text-ink"
        >
          {raw ? "Hide" : "Inspect"} raw output
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-alert">
          {error}
        </p>
      )}
      {raw && (
        <pre className="mt-3 max-h-80 overflow-auto border border-line bg-card p-3 font-mono text-[0.7rem] leading-relaxed text-ink-2">
          {JSON.stringify(reflection.output, null, 2)}
        </pre>
      )}
    </section>
  );
}
