import type { ContextItem } from "./retrieval";
import type { JobRow, MessageRow } from "./types";

/** One line of the NDJSON stream a research turn produces. */
export type TurnEvent =
  | { type: "user.saved"; message: MessageRow }
  | { type: "context"; items: ContextItem[] }
  | { type: "delta"; text: string }
  | { type: "agent.saved"; message: MessageRow }
  /** The reflection on this answer was queued; follow it at /api/jobs/[id]. */
  | { type: "reflection.queued"; job: JobRow }
  | { type: "error"; stage: "response"; error: string }
  | { type: "done" };
