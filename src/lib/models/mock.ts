import type { z } from "zod";

import { ModelError, type ModelProvider, type ObjectRequest, type StreamEvent } from "./types";

export type MockFixture = (req: ObjectRequest<z.ZodType>) => unknown;

/**
 * A stand-in that is not a model. For tests and for running the lab without
 * credentials. Every response says so, and the UI labels it SIMULATED.
 */
export function createMockProvider(fixtures: Record<string, MockFixture>): ModelProvider {
  return {
    info: {
      provider: "mock",
      model: "mock-reasoner",
      extractionModel: "mock-reasoner",
      label: "Mock provider (not a model)",
      local: true,
      configured: true,
      simulated: true,
    },

    async *streamText(req): AsyncIterable<StreamEvent> {
      const last = req.messages.at(-1)?.content ?? "";
      const cited = [...new Set(req.system.match(/^\[[CHQXPAK]-\d{3}\]/gm) ?? [])].slice(0, 3);
      const text = [
        "**Simulated response.** No model was called; `MODEL_PROVIDER=mock` is set.",
        "",
        `You asked: "${last.slice(0, 240)}"`,
        "",
        cited.length
          ? `Memory retrieved for this turn included ${cited.join(", ")}, which a real model would weigh here.`
          : "Nothing in memory matched this message.",
        "",
        "The open question I would investigate next: what evidence would distinguish accumulated memory from intellectual development?",
      ].join("\n");
      for (const word of text.split(/(?<=\s)/)) {
        if (req.signal?.aborted) return;
        yield { type: "text", text: word };
        await new Promise((r) => setTimeout(r, 4));
      }
      yield { type: "done", stopReason: "end_turn", servedBy: "mock-reasoner" };
    },

    async generateObject<S extends z.ZodType>(req: ObjectRequest<S>) {
      const fixture = fixtures[req.name];
      if (!fixture) throw new ModelError(`No mock fixture for "${req.name}".`, "invalid_output");
      const parsed = req.schema.safeParse(fixture(req as ObjectRequest<z.ZodType>));
      if (!parsed.success) {
        throw new ModelError(`Mock fixture "${req.name}" broke its schema.`, "invalid_output");
      }
      return { object: parsed.data as z.infer<S>, model: "mock-reasoner" };
    },
  };
}
