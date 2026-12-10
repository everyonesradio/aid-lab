import type { z } from "zod";

/**
 * The seam between AID-Lab and whatever model does the reasoning.
 *
 * Application code talks to this interface only. Memory, reflections and the
 * research log belong to AID-Lab, not to a provider, so swapping Claude for a
 * local open-weight model keeps the agent's intellectual history intact.
 */
export type ProviderId = "anthropic" | "ollama" | "mock";

export interface ModelInfo {
  provider: ProviderId;
  /** Model used for the agent's responses. */
  model: string;
  /** Model used for extraction and reflection. Often the same. */
  extractionModel: string;
  label: string;
  /** Runs on hardware we control. */
  local: boolean;
  /** Credentials or endpoint present. Unconfigured providers fail on call. */
  configured: boolean;
  /** Not a real model. Its output must never be mistaken for research. */
  simulated: boolean;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface GenerateRequest {
  system: string;
  messages: ChatTurn[];
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface Usage {
  inputTokens?: number;
  outputTokens?: number;
}

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "done"; stopReason: string | null; usage?: Usage; servedBy?: string };

export interface ObjectRequest<S extends z.ZodType> extends GenerateRequest {
  schema: S;
  /** Short name for the schema, used by providers that want one. */
  name: string;
}

export interface ObjectResult<T> {
  object: T;
  model: string;
  usage?: Usage;
}

export interface ModelProvider {
  info: ModelInfo;
  streamText(req: GenerateRequest): AsyncIterable<StreamEvent>;
  generateObject<S extends z.ZodType>(req: ObjectRequest<S>): Promise<ObjectResult<z.infer<S>>>;
}

export class ModelError extends Error {
  constructor(
    message: string,
    readonly code: "not_configured" | "refusal" | "truncated" | "invalid_output" | "upstream",
  ) {
    super(message);
    this.name = "ModelError";
  }
}
