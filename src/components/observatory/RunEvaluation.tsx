"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function RunEvaluation({ first }: { first: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await fetch("/api/evaluations", { method: "POST" });
            if (!res.ok) setError("The run failed and was not stored.");
            else router.refresh();
          })
        }
        className="bg-ink px-4 py-2 text-sm text-paper transition-colors hover:bg-signal-ink disabled:opacity-40"
      >
        {pending ? "Running memory-v1…" : first ? "Run baseline" : "Run memory-v1"}
      </button>
      <span className="text-xs text-muted">Deterministic. No model call, no cost.</span>
      {error && (
        <span role="alert" className="text-xs text-alert">
          {error}
        </span>
      )}
    </div>
  );
}
