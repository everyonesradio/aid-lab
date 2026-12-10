import { z } from "zod";

/**
 * What the agent is asked to make of a single exchange. Runs after every
 * response, as a separate model call, and is stored as its own reflection
 * record so the original answer is never rewritten.
 *
 * Kept free of numeric/length constraints: structured outputs enforce shape,
 * and the application clamps values itself.
 */
export const ExtractionSchema = z.object({
  summary: z
    .string()
    .describe("Two sentences at most: what was asked and what the agent concluded."),
  concepts: z
    .array(
      z.object({
        name: z.string().describe("Short canonical name, e.g. 'Psychological continuity'."),
        description: z.string().describe("One sentence, in the agent's own words."),
      }),
    )
    .describe("Up to 6 concepts that carry the exchange. Reuse existing names when they match."),
  relations: z
    .array(
      z.object({
        source: z.string().describe("Concept name, or an existing code like C-004."),
        target: z.string().describe("Concept name, or an existing code like C-004."),
        relation: z
          .string()
          .describe("Lowercase verb phrase: 'is a precondition for', 'contrasts with'."),
        rationale: z.string(),
      }),
    )
    .describe("Up to 6 relations between concepts."),
  hypotheses: z
    .array(
      z.object({
        statement: z.string().describe("A falsifiable claim, one sentence."),
        rationale: z.string(),
        confidence: z.number().describe("0 to 1. How strongly the exchange supports it."),
        source: z
          .enum(["user", "agent"])
          .describe("'user' if the human put the idea forward, 'agent' if the agent did."),
        revises: z
          .string()
          .nullable()
          .describe("Code of an existing hypothesis this one revises (e.g. H-002), else null."),
        concepts: z.array(z.string()).describe("Names of the concepts it involves."),
      }),
    )
    .describe("Up to 3. Only claims worth tracking over time; not restatements of fact."),
  questions: z
    .array(z.object({ text: z.string() }))
    .describe("Up to 3 unresolved questions the exchange raised."),
  contradictions: z
    .array(
      z.object({
        description: z.string(),
        refs: z.array(z.string()).describe("Codes of the existing records in tension."),
      }),
    )
    .describe("Tensions between this exchange and existing knowledge. Empty if none."),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

/**
 * A consolidation pass over a whole session against everything the lab
 * already holds. User-triggered in milestone 001.
 */
export const ConsolidationSchema = z.object({
  summary: z.string().describe("What changed in the agent's understanding, in 2-4 sentences."),
  connections: z
    .array(
      z.object({
        source: z.string().describe("Existing code (C-, H-, Q-)."),
        target: z.string().describe("Existing code (C-, H-, Q-)."),
        relation: z.string(),
        rationale: z.string(),
      }),
    )
    .describe("Links between records that were not connected before, ideally across sessions."),
  revisions: z
    .array(
      z.object({
        hypothesis: z.string().describe("Code of the current hypothesis, e.g. H-003."),
        statement: z.string().describe("The revised statement. Repeat it unchanged to keep it."),
        confidence: z.number(),
        stance: z.enum(["proposed", "supported", "challenged", "retired"]),
        note: z.string().describe("Why the agent's view changed. Cite the evidence by code."),
      }),
    )
    .describe("Only hypotheses whose statement, confidence or stance should change."),
  contradictions: z.array(z.object({ description: z.string(), refs: z.array(z.string()) })),
  questions: z
    .array(z.object({ text: z.string() }))
    .describe("New questions worth investigating next."),
  resolved_questions: z
    .array(z.object({ question: z.string(), resolution: z.string() }))
    .describe("Open questions (by code) the accumulated knowledge now answers."),
  procedures: z
    .array(z.object({ title: z.string(), description: z.string() }))
    .describe("Reusable research methods or approaches that worked, if any."),
  self_model: z
    .array(
      z.object({
        kind: z.enum(["interest", "assumption", "limitation", "change"]),
        text: z.string(),
      }),
    )
    .describe("Updates to how the agent describes its own interests, assumptions and limits."),
});
export type Consolidation = z.infer<typeof ConsolidationSchema>;
