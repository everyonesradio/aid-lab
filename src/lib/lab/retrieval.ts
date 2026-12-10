import "server-only";

import type { Db } from "@/lib/db/driver";

import { ref, type RefKind } from "./refs";
import { tokenize } from "./retrieval-tokens";
import {
  listClaims,
  listConcepts,
  listContradictions,
  listCurrentHypotheses,
  listProcedures,
  listQuestions,
} from "./repo";

export interface ContextItem {
  ref: string;
  kind: RefKind;
  label: string;
  text: string;
  score: number;
}

/**
 * Lexical retrieval with inverse-document-frequency weighting.
 *
 * Deliberately simple and inspectable: every retrieved record carries a score
 * the UI can show. Embedding retrieval (pgvector) is the next step and should
 * be measured against this baseline, not assumed to beat it.
 */
export async function retrieveContext(
  db: Db,
  query: string,
  opts: { limit?: number } = {},
): Promise<ContextItem[]> {
  // Only accepted records reach the agent. Proposals wait for a researcher (PRD FR-07).
  const [concepts, hypotheses, questions, procedures, contradictions, claims] = await Promise.all([
    listConcepts(db, "accepted"),
    listCurrentHypotheses(db, "accepted"),
    listQuestions(db, "open", "accepted"),
    listProcedures(db, "accepted"),
    listContradictions(db, "accepted"),
    listClaims(db, { scope: "accepted" }),
  ]);

  const docs: Omit<ContextItem, "score">[] = [
    ...concepts.map((c) => ({
      ref: ref("concept", c.id),
      kind: "concept" as const,
      label: c.name,
      text: `${c.name}. ${c.description}`,
    })),
    ...hypotheses.map((h) => ({
      ref: ref("hypothesis", h.id),
      kind: "hypothesis" as const,
      label: `v${h.version} · ${h.stance} · confidence ${h.confidence.toFixed(2)}`,
      text: h.statement,
    })),
    ...questions.map((q) => ({
      ref: ref("question", q.id),
      kind: "question" as const,
      label: `${q.origin} question`,
      text: q.text,
    })),
    ...procedures.map((p) => ({
      ref: ref("procedure", p.id),
      kind: "procedure" as const,
      label: p.title,
      text: `${p.title}. ${p.description}`,
    })),
    ...claims.map((k) => ({
      ref: ref("claim", k.id),
      kind: "claim" as const,
      label: `${k.kind} · ${k.origin === "user" ? "researcher" : "agent"}`,
      text: k.statement,
    })),
    ...contradictions
      .filter((x) => x.status === "open")
      .map((x) => ({
        ref: ref("contradiction", x.id),
        kind: "contradiction" as const,
        label: "open contradiction",
        text: x.description,
      })),
  ];

  const queryTerms = new Set(tokenize(query));
  if (queryTerms.size === 0 || docs.length === 0) return [];

  const docTerms = docs.map((d) => new Set(tokenize(d.text)));
  const df = new Map<string, number>();
  for (const terms of docTerms) for (const t of terms) df.set(t, (df.get(t) ?? 0) + 1);
  const n = docs.length;

  return docs
    .map((d, i) => {
      let score = 0;
      for (const t of queryTerms) {
        if (docTerms[i].has(t)) score += Math.log(1 + n / (df.get(t) ?? 1));
      }
      // Longer records match more words by chance; dampen that.
      score /= Math.sqrt(Math.max(4, docTerms[i].size) / 4);
      return { ...d, score: Number(score.toFixed(3)) };
    })
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 10);
}
