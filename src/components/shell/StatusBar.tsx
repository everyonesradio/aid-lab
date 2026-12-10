import { pad } from "@/components/ui/format";
import type { LabStatus } from "@/lib/lab/status";

/** Counts of accepted records: what the agent can actually draw on. */
export function StatusBar({ status }: { status: LabStatus }) {
  const s = status.stats;
  return (
    <footer className="mt-24 border-t border-line">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 font-mono text-[0.66rem] tracking-[0.06em] text-muted uppercase md:px-8">
        <span className="text-faint">∴ accepted</span>
        <span
          className="tabular"
          title="Sessions · messages · reflections · concepts · hypotheses · open questions · artifacts"
        >
          S{pad(s.sessions)} · M{pad(s.messages)} · R{pad(s.reflections)} · C{pad(s.concepts)} · H
          {pad(s.hypotheses)} · Q{pad(s.openQuestions)} · K{pad(s.claims)}
        </span>
        <span className="text-faint">::</span>
        <span>
          {status.model.provider}/{status.model.model}
        </span>
        <span className="ml-auto text-faint">
          No intelligence score. Every number here is a count of stored records.
        </span>
      </div>
    </footer>
  );
}
