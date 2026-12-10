"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** The session title, renameable in place (PRD FR-01). */
export function SessionTitle({ id, title }: { id: number; title: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      const res = await fetch(`/api/sessions/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: value }),
      });
      if (!res.ok) setError("Couldn't rename. Try again.");
      else {
        setEditing(false);
        setError(null);
        router.refresh();
      }
    });

  if (editing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <label htmlFor="session-title" className="sr-only">
          Session title
        </label>
        <input
          id="session-title"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
          maxLength={140}
          className="min-w-0 flex-1 border-b border-signal bg-transparent text-2xl font-semibold tracking-tight text-ink outline-none md:text-3xl"
        />
        <button
          type="submit"
          disabled={pending || !value.trim()}
          className="bg-ink px-3 py-1 text-xs text-paper disabled:opacity-40"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="px-2 py-1 text-xs text-muted"
        >
          Cancel
        </button>
        {error && <span className="text-xs text-alert">{error}</span>}
      </form>
    );
  }
  return (
    <h1 className="group flex items-start gap-3 text-2xl leading-tight font-semibold tracking-[-0.02em] text-ink md:text-3xl">
      {title}
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label="Rename session"
        className="mt-1.5 text-faint opacity-60 transition-opacity group-hover:opacity-100 hover:text-ink"
      >
        <Pencil size={15} strokeWidth={1.75} />
      </button>
    </h1>
  );
}
