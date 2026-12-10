import "server-only";

import type { Db } from "@/lib/db/driver";

import { ref, refsIn } from "./refs";
import {
  listClaims,
  listConcepts,
  listCurrentHypotheses,
  listEvaluationRuns,
  listProcedures,
  listQuestions,
  logEvent,
  one,
  rows,
} from "./repo";
import { retrieveContext } from "./retrieval";
import { tokenize } from "./retrieval-tokens";
import type { EvaluationRunRow, MessageRow } from "./types";

/*
 * memory-v1: a deterministic test suite over the lab's own records (PRD FR-11).
 * No model is called, so a run costs nothing and two runs over the same data
 * give the same numbers. It measures the memory system, not the model's
 * intelligence. See docs/evaluation.md.
 */

export const SUITE = "memory-v1";
export const SUITE_VERSION = 1;

export interface MetricDefinition {
  key: string;
  label: string;
  definition: string;
  formula: string;
  higherIsBetter: boolean;
}

export const METRICS: MetricDefinition[] = [
  {
    key: "recall_at_5",
    label: "Retrieval recall@5",
    definition:
      "For each accepted record, a probe built from half its words is sent to retrieval. A hit is the record coming back in the top five.",
    formula: "hits ÷ probes",
    higherIsBetter: true,
  },
  {
    key: "mrr",
    label: "Mean reciprocal rank",
    definition: "Where the target record ranks for its probe, averaged as 1 ÷ rank (0 if missed).",
    formula: "Σ (1 ÷ rank) ÷ probes",
    higherIsBetter: true,
  },
  {
    key: "citation_precision",
    label: "Citation precision",
    definition:
      "Of the record codes the agent cited in its answers, the share that were in the context it was given. A cited code it was not given is either invented or recalled from the transcript.",
    formula: "cited ∩ supplied ÷ cited",
    higherIsBetter: true,
  },
  {
    key: "citation_rate",
    label: "Citation rate",
    definition: "Share of answers given memory context that cite at least one record.",
    formula: "answers citing ≥1 code ÷ answers with context",
    higherIsBetter: true,
  },
  {
    key: "provenance",
    label: "Provenance completeness",
    definition:
      "Share of accepted records that trace to a reflection, a logged researcher action or the seed set.",
    formula: "records with a source ÷ accepted records",
    higherIsBetter: true,
  },
  {
    key: "review_coverage",
    label: "Review coverage",
    definition: "Share of model proposals a researcher has accepted or rejected.",
    formula: "decided ÷ proposed by the model",
    higherIsBetter: true,
  },
];

function probeFor(text: string): string {
  // Every other content word: enough to identify the record, not a copy of it.
  const words = [...new Set(tokenize(text))];
  return words.filter((_, i) => i % 2 === 0).join(" ") || words.join(" ");
}

const ratio = (n: number, d: number) => (d === 0 ? null : Number((n / d).toFixed(3)));

export async function runEvaluation(db: Db): Promise<EvaluationRunRow> {
  const [concepts, hypotheses, questions, claims, procedures] = await Promise.all([
    listConcepts(db, "accepted"),
    listCurrentHypotheses(db, "accepted"),
    listQuestions(db, "open", "accepted"),
    listClaims(db, { scope: "accepted" }),
    listProcedures(db, "accepted"),
  ]);

  const targets = [
    ...concepts.map((c) => ({ code: ref("concept", c.id), text: `${c.name} ${c.description}` })),
    ...hypotheses.map((h) => ({ code: ref("hypothesis", h.id), text: h.statement })),
    ...questions.map((q) => ({ code: ref("question", q.id), text: q.text })),
    ...claims.map((k) => ({ code: ref("claim", k.id), text: k.statement })),
    ...procedures.map((p) => ({
      code: ref("procedure", p.id),
      text: `${p.title} ${p.description}`,
    })),
  ];

  const probes: { code: string; probe: string; rank: number | null }[] = [];
  for (const t of targets) {
    const probe = probeFor(t.text);
    if (!probe) continue;
    const hits = await retrieveContext(db, probe, { limit: 20 });
    const idx = hits.findIndex((h) => h.ref === t.code);
    probes.push({ code: t.code, probe, rank: idx === -1 ? null : idx + 1 });
  }
  const hits5 = probes.filter((p) => p.rank !== null && p.rank <= 5).length;
  const rr = probes.reduce((sum, p) => sum + (p.rank ? 1 / p.rank : 0), 0);

  const answers = await rows<MessageRow>(
    db,
    `select * from messages where role = 'agent' and jsonb_array_length(context_refs) > 0 order by id`,
  );
  let cited = 0;
  let supported = 0;
  let citing = 0;
  const unsupported: { message: string; codes: string[] }[] = [];
  for (const m of answers) {
    const codes = refsIn(m.content).filter((c) => !/^[SMR]-/.test(c));
    if (codes.length) citing++;
    cited += codes.length;
    const ok = codes.filter((c) => m.context_refs.includes(c));
    supported += ok.length;
    const bad = codes.filter((c) => !m.context_refs.includes(c));
    if (bad.length) unsupported.push({ message: ref("message", m.id), codes: bad });
  }

  const sourced = await one<{ total: number; sourced: number }>(
    db,
    `with accepted as (
       select 'C-' || lpad(id::text, 3, '0') as code, reflection_id, null::text as origin from concepts where review_status = 'accepted'
       union all select 'H-' || lpad(id::text, 3, '0'), reflection_id, source from hypotheses where review_status = 'accepted'
       union all select 'Q-' || lpad(id::text, 3, '0'), reflection_id, origin from questions where review_status = 'accepted'
       union all select 'K-' || lpad(id::text, 3, '0'), reflection_id, origin from claims where review_status = 'accepted'
       union all select 'P-' || lpad(id::text, 3, '0'), reflection_id, null from procedures where review_status = 'accepted'
       union all select 'A-' || lpad(id::text, 3, '0'), reflection_id, origin from self_model where review_status = 'accepted'
     )
     select count(*)::int as total,
       count(*) filter (where reflection_id is not null
         or origin in ('founding', 'system')
         or exists (select 1 from events e where e.ref = accepted.code))::int as sourced
     from accepted`,
  );

  const review = await one<{ decided: number; proposed: number }>(
    db,
    `with proposals as (
       select review_status from concepts where reflection_id is not null
       union all select review_status from hypotheses where reflection_id is not null
       union all select review_status from questions where reflection_id is not null
       union all select review_status from contradictions where reflection_id is not null
       union all select review_status from procedures where reflection_id is not null
       union all select review_status from self_model where reflection_id is not null
     )
     select count(*) filter (where review_status in ('accepted', 'rejected'))::int as decided,
            count(*)::int as proposed from proposals`,
  );

  const metrics: Record<string, number | null> = {
    recall_at_5: ratio(hits5, probes.length),
    mrr: ratio(rr, probes.length),
    citation_precision: ratio(supported, cited),
    citation_rate: ratio(citing, answers.length),
    provenance: ratio(sourced?.sourced ?? 0, sourced?.total ?? 0),
    review_coverage: ratio(review?.decided ?? 0, review?.proposed ?? 0),
  };

  const previous = await listEvaluationRuns(db, SUITE);
  const baseline = previous[0] ?? null;
  const details = {
    probes,
    answersChecked: answers.length,
    cited,
    unsupported,
    acceptedRecords: sourced?.total ?? 0,
    proposals: review?.proposed ?? 0,
  };
  const run = (await one<EvaluationRunRow>(
    db,
    `insert into evaluation_runs (suite, version, metrics, details, baseline_run_id)
     values ($1,$2,$3,$4,$5) returning *`,
    [SUITE, SUITE_VERSION, JSON.stringify(metrics), JSON.stringify(details), baseline?.id ?? null],
  ))!;
  await logEvent(db, {
    type: "evaluation.run",
    actor: "researcher",
    summary: `${SUITE} run ${run.id}: recall@5 ${metrics.recall_at_5 ?? "n/a"}, citation precision ${metrics.citation_precision ?? "n/a"}`,
    data: { runId: run.id, metrics, baseline: baseline?.id ?? null },
  });
  return run;
}
