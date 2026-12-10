import "server-only";

import type { Db } from "@/lib/db/driver";

import { METRICS, SUITE } from "./evaluation";
import { listEvaluationRuns, one, rows } from "./repo";
import type { EvaluationRunRow } from "./types";

/*
 * The Development Observatory's numbers. Every value is computed from stored
 * records on request; nothing is estimated or simulated. A metric with no
 * data says so rather than showing zero (PRD FR-13).
 */

export interface Indicator {
  key: string;
  label: string;
  definition: string;
  formula: string;
  value: number | null;
  display: string;
  numerator: number | null;
  denominator: number | null;
  /** Where the number comes from, for the "show records" link. */
  source: string;
  status: "measured" | "no_data" | "not_measured";
}

export interface SessionPoint {
  sessionId: number;
  title: string;
  answers: number;
  contextPerAnswer: number;
  accepted: number;
  rejected: number;
  pending: number;
}

export interface Observatory {
  indicators: Indicator[];
  unmeasured: { label: string; reason: string }[];
  sessions: SessionPoint[];
  runs: EvaluationRunRow[];
  latest: EvaluationRunRow | null;
  baseline: EvaluationRunRow | null;
}

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);

function indicator(
  base: Omit<Indicator, "value" | "display" | "status">,
  kind: "ratio" | "count" = "ratio",
): Indicator {
  const { numerator: n, denominator: d } = base;
  const value =
    kind === "count" ? n : n === null || d === null || d === 0 ? null : Number((n / d).toFixed(3));
  return {
    ...base,
    value,
    display: kind === "count" ? String(n ?? "—") : pct(value),
    status: value === null ? "no_data" : "measured",
  };
}

export async function getObservatory(db: Db): Promise<Observatory> {
  const runs = await listEvaluationRuns(db, SUITE);
  const latest = runs.at(-1) ?? null;
  const baseline = runs[0] ?? null;

  const c = (await one<Record<string, number>>(
    db,
    `select
      (select count(*)::int from concepts where review_status = 'accepted') as concepts,
      (select count(*)::int from concepts c where review_status = 'accepted' and exists (
         select 1 from relations r where r.review_status = 'accepted'
           and ('C-' || lpad(c.id::text, 3, '0') in (r.source_ref, r.target_ref)))) as linked,
      (select count(*)::int from hypotheses where source = 'agent' and review_status = 'accepted') as h_accepted,
      (select count(*)::int from hypotheses where source = 'agent' and review_status = 'rejected') as h_rejected,
      (select count(*)::int from hypotheses where version > 1 and review_status = 'accepted') as revisions,
      (select count(*)::int from contradictions where review_status = 'accepted') as contradictions,
      (select count(*)::int from messages where role = 'agent') as answers,
      (select count(*)::int from messages where role = 'agent' and jsonb_array_length(context_refs) > 0) as with_context`,
  ))!;

  const metricDef = (key: string) => METRICS.find((m) => m.key === key)!;
  const fromRun = (key: string, label: string): Indicator => {
    const def = metricDef(key);
    const value = latest?.metrics[key] ?? null;
    return {
      key,
      label,
      definition: def.definition,
      formula: def.formula,
      value,
      display: pct(value),
      numerator: null,
      denominator: null,
      source: latest ? `Evaluation run ${latest.id} (${SUITE})` : `No ${SUITE} run yet`,
      status: value === null ? "no_data" : "measured",
    };
  };

  const indicators: Indicator[] = [
    fromRun("recall_at_5", "Retention"),
    indicator({
      key: "integration",
      label: "Knowledge integration",
      definition:
        "Share of accepted concepts connected to at least one other accepted record. Isolated concepts are stored but not yet understood in relation to anything.",
      formula: "concepts with ≥1 accepted relation ÷ accepted concepts",
      numerator: c.linked,
      denominator: c.concepts,
      source: "concepts, relations",
    }),
    indicator({
      key: "hypothesis_quality",
      label: "Hypothesis quality",
      definition:
        "Share of the agent's reviewed hypotheses that a researcher accepted. A proxy for whether its proposals are worth keeping, judged by a human.",
      formula: "accepted ÷ (accepted + rejected), agent-proposed",
      numerator: c.h_accepted,
      denominator: c.h_accepted + c.h_rejected,
      source: "hypotheses where source = agent",
    }),
    indicator(
      {
        key: "self_correction",
        label: "Self-correction",
        definition:
          "Accepted revisions to earlier hypotheses plus accepted contradictions. Counts changes of mind that survived review.",
        formula: "accepted revisions + accepted contradictions",
        numerator: c.revisions + c.contradictions,
        denominator: null,
        source: `${c.revisions} revisions, ${c.contradictions} contradictions`,
      },
      "count",
    ),
    fromRun("citation_precision", "Source attribution"),
    indicator({
      key: "memory_use",
      label: "Memory use",
      definition: "Share of the agent's answers that were given accepted records as context.",
      formula: "answers with ≥1 retrieved record ÷ answers",
      numerator: c.with_context,
      denominator: c.answers,
      source: "messages.context_refs",
    }),
  ];

  const sessions = await rows<SessionPoint>(
    db,
    `select s.id as "sessionId", s.title,
       (select count(*)::int from messages m where m.session_id = s.id and m.role = 'agent') as answers,
       coalesce((select avg(jsonb_array_length(m.context_refs))::float from messages m
                 where m.session_id = s.id and m.role = 'agent'), 0) as "contextPerAnswer",
       ${["accepted", "rejected"]
         .map(
           (st) => `(select count(*)::int from (
              select review_status from concepts x join reflections r on r.id = x.reflection_id where r.session_id = s.id
              union all select review_status from hypotheses where session_id = s.id and reflection_id is not null
              union all select review_status from questions where session_id = s.id and reflection_id is not null
            ) t where review_status = '${st}') as ${st}`,
         )
         .join(",\n")},
       (select count(*)::int from (
          select review_status from concepts x join reflections r on r.id = x.reflection_id where r.session_id = s.id
          union all select review_status from hypotheses where session_id = s.id and reflection_id is not null
          union all select review_status from questions where session_id = s.id and reflection_id is not null
        ) t where review_status in ('proposed', 'deferred')) as pending
     from sessions s order by s.id`,
  );

  return {
    indicators,
    unmeasured: [
      {
        label: "Transfer",
        reason:
          "Needs a held-out question set from a domain the agent has not studied, scored before and after. Not built yet.",
      },
      {
        label: "Reasoning consistency",
        reason:
          "Needs the same question asked repeatedly under fixed memory and a rubric for agreement. Not built yet.",
      },
    ],
    sessions,
    runs,
    latest,
    baseline,
  };
}
