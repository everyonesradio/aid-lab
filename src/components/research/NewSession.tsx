"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { pad } from "@/components/ui/format";

interface Q {
  id: number;
  text: string;
  origin: string;
}

/** Start from a question the lab already holds, or bring a new one. */
export function NewSession({ questions, focus }: { questions: Q[]; focus: number | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<"existing" | "new">(
    focus || questions.length ? "existing" : "new",
  );
  const [focusId, setFocusId] = useState<number | null>(focus ?? questions[0]?.id ?? null);
  const [question, setQuestion] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      const body =
        mode === "existing"
          ? { focusQuestionId: focusId, title: title || undefined }
          : { question, title: title || undefined };
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        session?: { id: number };
        error?: string;
      };
      if (!res.ok || !data.session) setError(data.error ?? "Couldn't open the session.");
      else router.push(`/research/${data.session.id}`);
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-4 border border-line bg-card p-5"
    >
      <div role="tablist" aria-label="Session focus" className="flex gap-1">
        {(
          [
            ["existing", "From a held question"],
            ["new", "A new question"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={mode === k}
            onClick={() => setMode(k)}
            className={`border px-2.5 py-1 font-mono text-[0.66rem] tracking-[0.08em] uppercase ${
              mode === k
                ? "border-ink bg-ink text-paper"
                : "border-line-2 text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "existing" ? (
        <fieldset className="max-h-72 space-y-1 overflow-y-auto pr-1">
          <legend className="sr-only">Focus question</legend>
          {questions.map((q) => (
            <label
              key={q.id}
              className={`flex cursor-pointer gap-3 border px-3 py-2 transition-colors ${
                focusId === q.id
                  ? "border-signal bg-signal-soft/50"
                  : "border-transparent hover:border-line"
              }`}
            >
              <input
                type="radio"
                name="focus"
                checked={focusId === q.id}
                onChange={() => setFocusId(q.id)}
                className="sr-only"
              />
              <span className="font-mono text-[0.68rem] text-faint tabular">Q-{pad(q.id)}</span>
              <span className="font-display text-lg leading-snug text-ink">{q.text}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <label className="block">
          <span className="label">Your question</span>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            maxLength={600}
            placeholder="What do you want to find out?"
            className="mt-1.5 w-full resize-y border border-line-2 bg-paper px-3 py-2 font-display text-xl leading-snug outline-none placeholder:font-sans placeholder:text-sm placeholder:text-faint focus:border-signal"
          />
          <span className="mt-1 block text-xs text-muted">
            Saved as an accepted question the agent can retrieve.
          </span>
        </label>
      )}

      <label className="block">
        <span className="label">Title (optional)</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={140}
          placeholder="Defaults to the question"
          className="mt-1.5 w-full border border-line-2 bg-paper px-3 py-1.5 text-sm outline-none focus:border-signal"
        />
      </label>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending || (mode === "existing" ? !focusId : !question.trim())}
          className="bg-ink px-4 py-2 text-sm text-paper transition-colors hover:bg-signal-ink disabled:opacity-40"
        >
          {pending ? "Opening…" : "Open session"}
        </button>
        {error && (
          <p role="alert" className="text-sm text-alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
