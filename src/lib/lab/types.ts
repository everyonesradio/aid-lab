export type ReviewStatus = "proposed" | "accepted" | "rejected" | "deferred";

/** Fields every reviewable knowledge record carries (PRD FR-07, FR-09). */
export interface Reviewed {
  review_status: ReviewStatus;
  reviewed_at: string | null;
}

/**
 * When a record entered and left accepted memory (ADR 0006). Set by the
 * database, never by application code. superseded_at is null while held.
 */
export interface Held {
  accepted_at: string | null;
  superseded_at: string | null;
}

export interface SessionRow {
  id: number;
  title: string;
  focus_question_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface SessionSummary extends SessionRow {
  message_count: number;
  reflection_count: number;
  focus_question: string | null;
  last_summary: string | null;
}

export interface MessageRow {
  id: number;
  session_id: number;
  role: "user" | "agent";
  content: string;
  provider: string | null;
  model: string | null;
  context_refs: string[];
  stop_reason: string | null;
  created_at: string;
}

export interface ReflectionRow {
  id: number;
  session_id: number | null;
  message_id: number | null;
  kind: "extraction" | "consolidation";
  summary: string;
  provider: string;
  model: string;
  output: unknown;
  created_at: string;
}

export interface ConceptRow extends Reviewed, Held {
  id: number;
  slug: string;
  name: string;
  description: string;
  mentions: number;
  reflection_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface RelationRow extends Reviewed, Held {
  id: number;
  source_ref: string;
  target_ref: string;
  relation: string;
  rationale: string | null;
  reflection_id: number | null;
  created_at: string;
}

export interface HypothesisRow extends Reviewed, Held {
  id: number;
  lineage_id: number;
  version: number;
  statement: string;
  rationale: string | null;
  confidence: number;
  stance: "proposed" | "supported" | "challenged" | "retired";
  source: "user" | "agent";
  status: "current" | "superseded" | "candidate";
  supersedes_id: number | null;
  revision_note: string | null;
  session_id: number | null;
  reflection_id: number | null;
  created_at: string;
}

export interface QuestionRow extends Reviewed {
  id: number;
  text: string;
  origin: "founding" | "user" | "agent";
  status: "open" | "resolved";
  resolution: string | null;
  proposed_resolution: string | null;
  session_id: number | null;
  reflection_id: number | null;
  created_at: string;
}

export interface ContradictionRow extends Reviewed {
  id: number;
  description: string;
  refs: string[];
  status: "open" | "resolved";
  session_id: number | null;
  reflection_id: number | null;
  created_at: string;
}

export interface ProcedureRow extends Reviewed {
  id: number;
  title: string;
  description: string;
  session_id: number | null;
  reflection_id: number | null;
  created_at: string;
}

export interface SelfModelRow extends Reviewed {
  id: number;
  kind: "capability" | "limitation" | "interest" | "assumption" | "change";
  text: string;
  origin: "system" | "reflection";
  reflection_id: number | null;
  created_at: string;
}

export interface EventRow {
  id: number;
  type: string;
  actor: "system" | "agent" | "researcher";
  /** Email of the signed-in researcher, when actor is 'researcher' and auth is on. */
  researcher: string | null;
  summary: string;
  ref: string | null;
  session_id: number | null;
  reflection_id: number | null;
  data: Record<string, unknown> | null;
  created_at: string;
}

export interface ClaimRow extends Reviewed, Held {
  id: number;
  kind: "observation" | "claim" | "conclusion";
  statement: string;
  origin: "user" | "agent";
  source: string | null;
  message_id: number | null;
  session_id: number | null;
  reflection_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface EvaluationRunRow {
  id: number;
  suite: string;
  version: number;
  metrics: Record<string, number | null>;
  details: Record<string, unknown>;
  baseline_run_id: number | null;
  created_at: string;
}

export interface LabStats {
  sessions: number;
  messages: number;
  reflections: number;
  consolidations: number;
  concepts: number;
  relations: number;
  hypotheses: number;
  revisions: number;
  openQuestions: number;
  contradictions: number;
  procedures: number;
  claims: number;
  pending: number;
}

export type JobKind = "reflection" | "consolidation";
export type JobStatus = "queued" | "running" | "completed" | "failed" | "timed_out";

export interface JobRow {
  id: number;
  kind: JobKind;
  status: JobStatus;
  session_id: number | null;
  message_id: number | null;
  researcher: string | null;
  attempt: number;
  retry_of: number | null;
  error: string | null;
  /** Codes of the records the job proposed, once completed. */
  result: { reflection: number; created: string[]; reused: string[] } | null;
  created_at: string;
  started_at: string | null;
  deadline_at: string | null;
  finished_at: string | null;
}
