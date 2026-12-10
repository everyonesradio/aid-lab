import type { LabStatus } from "@/lib/lab/status";

/** Says plainly when the lab is not doing real, persisted research. */
export function Notices({ status }: { status: LabStatus }) {
  const notes: { tone: "warn" | "alert"; text: string }[] = [];
  if (status.model.simulated) {
    notes.push({
      tone: "warn",
      text: "MODEL_PROVIDER=mock. Responses and reflections are simulated, not produced by a model. Don't treat them as research.",
    });
  } else if (!status.model.configured) {
    notes.push({
      tone: "alert",
      text: `No credentials for ${status.model.label}. Set ANTHROPIC_API_KEY in .env.local to run research sessions.`,
    });
  }
  if (status.persistence === "ephemeral") {
    notes.push({
      tone: "warn",
      text: "Memory is ephemeral: everything recorded here is lost when the server restarts. Set DATABASE_URL (or connect Supabase) to persist it.",
    });
  }
  if (!notes.length) return null;
  return (
    <div className="border-b border-line">
      {notes.map((n) => (
        <p
          key={n.text}
          role="status"
          className={`px-5 py-2 font-mono text-[0.72rem] md:px-8 ${
            n.tone === "alert" ? "text-alert" : "text-warn"
          }`}
        >
          ▲ {n.text}
        </p>
      ))}
    </div>
  );
}
