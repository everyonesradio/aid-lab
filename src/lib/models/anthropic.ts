import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

import {
  ModelError,
  type GenerateRequest,
  type ModelProvider,
  type ObjectRequest,
  type StreamEvent,
} from "./types";

const DEFAULT_MODEL = "claude-opus-5-5";

export function createAnthropicProvider(): ModelProvider {
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  const extractionModel = process.env.ANTHROPIC_EXTRACTION_MODEL || model;
  const configured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  let client: Anthropic | null = null;
  const getClient = () => {
    if (!configured) {
      throw new ModelError(
        "ANTHROPIC_API_KEY is not set. Add it to .env.local (server-side only).",
        "not_configured",
      );
    }
    return (client ??= new Anthropic());
  };

  return {
    info: {
      provider: "anthropic",
      model,
      extractionModel,
      label: "Anthropic Claude",
      local: false,
      configured,
      simulated: false,
    },

    async *streamText(req: GenerateRequest): AsyncIterable<StreamEvent> {
      // Server-side fallback: if a safety classifier declines, the API re-runs
      // the request on a fallback model inside the same call.
      const stream = getClient().beta.messages.stream(
        {
          model,
          max_tokens: req.maxTokens ?? 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "high" },
          system: req.system,
          messages: req.messages,
        },
        { signal: req.signal },
      );
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            yield { type: "text", text: event.delta.text };
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") {
          throw new ModelError("The model declined to answer this request.", "refusal");
        }
        yield {
          type: "done",
          stopReason: final.stop_reason,
          servedBy: final.model,
          usage: {
            inputTokens: final.usage.input_tokens,
            outputTokens: final.usage.output_tokens,
          },
        };
      } catch (err) {
        throw toModelError(err);
      }
    },

    async generateObject<S extends z.ZodType>(req: ObjectRequest<S>) {
      try {
        const res = await getClient().messages.parse(
          {
            model: extractionModel,
            max_tokens: req.maxTokens ?? 16000,
            output_config: { effort: "medium", format: zodOutputFormat(req.schema) },
            system: req.system,
            messages: req.messages,
          },
          { signal: req.signal },
        );
        if (res.stop_reason === "refusal") {
          throw new ModelError("The model declined to produce this reflection.", "refusal");
        }
        if (res.stop_reason === "max_tokens") {
          throw new ModelError("Reflection was cut off at the token limit.", "truncated");
        }
        if (res.parsed_output == null) {
          throw new ModelError("Reflection output did not match the schema.", "invalid_output");
        }
        return {
          object: res.parsed_output as z.infer<S>,
          model: res.model,
          usage: { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens },
        };
      } catch (err) {
        throw toModelError(err);
      }
    },
  };
}

function toModelError(err: unknown): Error {
  if (err instanceof ModelError) return err;
  if (err instanceof Anthropic.AuthenticationError) {
    return new ModelError("Anthropic rejected the API key.", "not_configured");
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new ModelError("Anthropic rate limit reached. Try again shortly.", "upstream");
  }
  if (err instanceof Anthropic.APIError) {
    return new ModelError(`Anthropic API error ${err.status ?? ""}: ${err.message}`, "upstream");
  }
  return err instanceof Error ? err : new Error(String(err));
}
