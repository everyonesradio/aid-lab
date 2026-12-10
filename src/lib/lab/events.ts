import type { ContextItem } from "./retrieval";
import type { MessageRow, ReflectionRow } from "./types";

/** One line of the NDJSON stream a research turn produces. */
export type TurnEvent =
  | { type: "user.saved"; message: MessageRow }
  | { type: "context"; items: ContextItem[] }
  | { type: "delta"; text: string }
  | { type: "agent.saved"; message: MessageRow }
  | { type: "extraction.started" }
  | { type: "extraction.saved"; reflection: ReflectionRow; created: string[]; reused: string[] }
  | { type: "extraction.failed"; error: string }
  | { type: "error"; stage: "response"; error: string }
  | { type: "done" };
