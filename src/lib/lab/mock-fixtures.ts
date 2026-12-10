import type { MockFixture } from "@/lib/models/mock";

import { tokenize } from "./retrieval-tokens";
import type { Consolidation, Extraction } from "./schemas";

/**
 * Deterministic reflections for the mock provider. Crude on purpose: they
 * exercise every write path (new concepts, relations, hypotheses, revisions,
 * questions) without pretending to understand anything.
 */
export const mockFixtures: Record<string, MockFixture> = {
  extraction: (req) => {
    const text = req.messages.at(-1)?.content ?? "";
    const human = /<human>\s*([\s\S]*?)\s*<\/human>/.exec(text)?.[1] ?? text;
    const terms = [...new Set(tokenize(human))].slice(0, 3);
    const names = terms.map((t) => t[0].toUpperCase() + t.slice(1));
    const existing = req.system.match(/\[H-\d{3}\]/)?.[0]?.slice(1, -1) ?? null;
    const out: Extraction = {
      summary: `[mock] The human asked about ${names.join(", ") || "an unnamed topic"}.`,
      concepts: names.map((n) => ({
        name: n,
        description: `[mock] Term taken from the question.`,
      })),
      relations:
        names.length >= 2
          ? [
              {
                source: names[0],
                target: names[1],
                relation: "co-occurs with",
                rationale: "[mock]",
              },
            ]
          : [],
      hypotheses: names.length
        ? [
            {
              statement: `[mock] ${names[0]} matters to the question asked.`,
              rationale: "[mock] Placeholder claim.",
              confidence: 0.4,
              source: "agent",
              revises: existing,
              concepts: names.slice(0, 2),
            },
          ]
        : [],
      questions: [{ text: `[mock] What would count as evidence about ${names[0] ?? "this"}?` }],
      contradictions: [],
    };
    return out;
  },
  consolidation: (req) => {
    const text = req.messages.at(-1)?.content ?? "";
    const h = text.match(/\[(H-\d{3})\][^\n]*confidence (\d\.\d+): ([^\n]+)/);
    const c = [...new Set(text.match(/C-\d{3}/g) ?? [])];
    const out: Consolidation = {
      summary: "[mock] Consolidation ran without a model.",
      connections:
        c.length >= 2
          ? [{ source: c[0], target: c[c.length - 1], relation: "relates to", rationale: "[mock]" }]
          : [],
      revisions: h
        ? [
            {
              hypothesis: h[1],
              statement: h[3],
              confidence: Math.max(0, Number(h[2]) - 0.1),
              stance: "challenged",
              note: "[mock] Lowered to exercise the revision path.",
            },
          ]
        : [],
      contradictions: [],
      questions: [],
      resolved_questions: [],
      procedures: [],
      self_model: [],
    };
    return out;
  },
};
