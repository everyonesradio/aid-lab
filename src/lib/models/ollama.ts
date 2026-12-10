import "server-only";

import { z } from "zod";

import {
  ModelError,
  type GenerateRequest,
  type ModelProvider,
  type ObjectRequest,
  type StreamEvent,
} from "./types";

/**
 * Local open-weight models through Ollama's native /api/chat endpoint.
 *
 * Not exercised in milestone 001. It exists so the seam is real: the lab
 * should run against a local model by changing MODEL_PROVIDER, nothing else.
 */
export function createOllamaProvider(): ModelProvider {
  const baseUrl = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");
  const model = process.env.OLLAMA_MODEL || "qwen3:14b";

  const chat = (req: GenerateRequest, extra: Record<string, unknown>) =>
    fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: req.signal,
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: req.system }, ...req.messages],
        options: { num_predict: req.maxTokens ?? 8000 },
        ...extra,
      }),
    }).catch((err: unknown) => {
      throw new ModelError(`Could not reach Ollama at ${baseUrl}: ${String(err)}`, "upstream");
    });

  return {
    info: {
      provider: "ollama",
      model,
      extractionModel: model,
      label: "Ollama (local)",
      local: true,
      configured: Boolean(process.env.OLLAMA_BASE_URL || process.env.OLLAMA_MODEL),
      simulated: false,
    },

    async *streamText(req): AsyncIterable<StreamEvent> {
      const res = await chat(req, { stream: true });
      if (!res.ok || !res.body) {
        throw new ModelError(`Ollama returned ${res.status}`, "upstream");
      }
      const decoder = new TextDecoder();
      let buffer = "";
      let usage: StreamEvent | null = null;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(chunk, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const data = JSON.parse(line) as {
            message?: { content?: string };
            done?: boolean;
            done_reason?: string;
            prompt_eval_count?: number;
            eval_count?: number;
          };
          if (data.message?.content) yield { type: "text", text: data.message.content };
          if (data.done) {
            usage = {
              type: "done",
              stopReason: data.done_reason ?? "stop",
              servedBy: model,
              usage: { inputTokens: data.prompt_eval_count, outputTokens: data.eval_count },
            };
          }
        }
      }
      yield usage ?? { type: "done", stopReason: null, servedBy: model };
    },

    async generateObject<S extends z.ZodType>(req: ObjectRequest<S>) {
      const res = await chat(req, { stream: false, format: z.toJSONSchema(req.schema) });
      if (!res.ok) throw new ModelError(`Ollama returned ${res.status}`, "upstream");
      const data = (await res.json()) as { message?: { content?: string } };
      let parsed: unknown;
      try {
        parsed = JSON.parse(data.message?.content ?? "");
      } catch {
        throw new ModelError("Local model returned invalid JSON.", "invalid_output");
      }
      const result = req.schema.safeParse(parsed);
      if (!result.success) {
        throw new ModelError("Local model output did not match the schema.", "invalid_output");
      }
      return { object: result.data as z.infer<S>, model };
    },
  };
}
