# Evaluation

The first experiment is not "is it conscious" or "is it smarter". It is: **does accumulated, reviewed memory measurably improve how the lab organizes knowledge?** Everything here is a count or ratio over stored records, defined before it is measured.

## Suite `memory-v1` (`src/lib/lab/evaluation.ts`)

Deterministic, no model call. Each run is stored in `evaluation_runs` with its metrics, details and the baseline (the suite's first run).

| Metric                  | Definition                                                                   | Formula                       |
| ----------------------- | ---------------------------------------------------------------------------- | ----------------------------- |
| Retrieval recall@5      | Each accepted record is probed with every other content word of its own text | hits in top 5 ÷ probes        |
| MRR                     | Rank of the target for its probe                                             | Σ 1/rank ÷ probes             |
| Citation precision      | Codes the agent cited that were in the context it was given                  | cited ∩ supplied ÷ cited      |
| Citation rate           | Answers with context that cite anything                                      | citing ÷ answers with context |
| Provenance completeness | Accepted records traceable to a reflection, a logged action or the seed set  | sourced ÷ accepted            |
| Review coverage         | Model proposals a person has decided                                         | decided ÷ proposed            |

What it can't tell you: whether retrieval finds records from a _paraphrase_ (probes share words with targets), whether answers are correct, or whether the agent reasons better. Recall@5 near 1.0 on a small lab is expected; watch it as memory grows and records start to interfere.

## Observatory indicators (`src/lib/lab/metrics.ts`)

Retention (recall@5), knowledge integration, hypothesis quality (human acceptance rate of agent hypotheses), self-correction (accepted revisions + contradictions), source attribution (citation precision), memory use. Each shows its formula, numerator and denominator. With no data the UI says "No data", never 0%.

## Not measured yet

- **Transfer**: needs a held-out question set from an unstudied domain, scored before and after.
- **Reasoning consistency**: needs repeated questions under fixed memory and an agreement rubric.
- **Semantic retrieval**: needs paraphrased probes, written by people, to compare lexical against embeddings.

These are milestone 002. They need a model-graded or human-graded rubric and a budget decision.
