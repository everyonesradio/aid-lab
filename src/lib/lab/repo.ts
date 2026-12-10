import "server-only";

import { currentResearcher } from "@/lib/auth/context";
import type { Db } from "@/lib/db/driver";

import type {
  ClaimRow,
  ConceptRow,
  ContradictionRow,
  EvaluationRunRow,
  EventRow,
  HypothesisRow,
  LabStats,
  MessageRow,
  ProcedureRow,
  QuestionRow,
  ReflectionRow,
  RelationRow,
  SelfModelRow,
  SessionRow,
  SessionSummary,
} from "./types";

/** Dates become ISO strings so rows serialize the same from every driver. */
export async function rows<T>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  const out = await db.query<Record<string, unknown>>(sql, params);
  for (const row of out) {
    for (const key of Object.keys(row)) {
      const v = row[key];
      if (v instanceof Date) row[key] = v.toISOString();
    }
  }
  return out as T[];
}

export async function one<T>(db: Db, sql: string, params: unknown[] = []): Promise<T | null> {
  return (await rows<T>(db, sql, params))[0] ?? null;
}

export async function logEvent(
  db: Db,
  e: {
    type: string;
    summary: string;
    ref?: string | null;
    actor?: "system" | "agent" | "researcher";
    sessionId?: number | null;
    reflectionId?: number | null;
    data?: Record<string, unknown>;
  },
): Promise<void> {
  await db.query(
    `insert into events (type, actor, researcher, summary, ref, session_id, reflection_id, data) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      e.type,
      e.actor ?? "system",
      e.actor === "researcher" ? currentResearcher() : null,
      e.summary,
      e.ref ?? null,
      e.sessionId ?? null,
      e.reflectionId ?? null,
      e.data ? JSON.stringify(e.data) : null,
    ],
  );
}

// ── Sessions ────────────────────────────────────────────────────────────────

export function listSessions(db: Db, opts: { limit?: number; q?: string } = {}) {
  const q = opts.q?.trim() ? `%${opts.q.trim().toLowerCase()}%` : null;
  return rows<SessionSummary>(
    db,
    `select s.*,
       (select count(*)::int from messages m where m.session_id = s.id) as message_count,
       (select count(*)::int from reflections r where r.session_id = s.id) as reflection_count,
       q.text as focus_question,
       (select r.summary from reflections r where r.session_id = s.id order by r.id desc limit 1) as last_summary
     from sessions s left join questions q on q.id = s.focus_question_id
     where $2::text is null
        or lower(s.title) like $2
        or lower(coalesce(q.text, '')) like $2
        or exists (select 1 from messages m where m.session_id = s.id and lower(m.content) like $2)
     order by s.updated_at desc limit $1`,
    [opts.limit ?? 50, q],
  );
}

export function getSession(db: Db, id: number) {
  return one<SessionSummary>(
    db,
    `select s.*, q.text as focus_question, 0 as message_count, 0 as reflection_count, null as last_summary
     from sessions s left join questions q on q.id = s.focus_question_id where s.id = $1`,
    [id],
  );
}

export async function createSession(
  db: Db,
  input: { title: string; focusQuestionId?: number | null; newQuestion?: string | null },
): Promise<SessionRow> {
  return db.transaction(async (tx) => {
    let focusId = input.focusQuestionId ?? null;
    const session = (await one<SessionRow>(
      tx,
      `insert into sessions (title, focus_question_id) values ($1, $2) returning *`,
      [input.title, focusId],
    ))!;
    if (!focusId && input.newQuestion) {
      const q = (await one<QuestionRow>(
        tx,
        `insert into questions (text, origin, session_id, review_status, reviewed_at)
         values ($1, 'user', $2, 'accepted', now()) returning *`,
        [input.newQuestion, session.id],
      ))!;
      focusId = q.id;
      await tx.query(`update sessions set focus_question_id = $1 where id = $2`, [
        focusId,
        session.id,
      ]);
      session.focus_question_id = focusId;
    }
    await logEvent(tx, {
      type: "session.started",
      summary: `Research session opened: ${input.title}`,
      ref: `S-${String(session.id).padStart(3, "0")}`,
      actor: "researcher",
      sessionId: session.id,
    });
    return session;
  });
}

export async function renameSession(db: Db, id: number, title: string) {
  const row = await one<SessionRow>(
    db,
    `update sessions set title = $2, updated_at = now() where id = $1 returning *`,
    [id, title],
  );
  if (row) {
    await logEvent(db, {
      type: "session.renamed",
      summary: `Session renamed: ${title}`,
      ref: `S-${String(id).padStart(3, "0")}`,
      actor: "researcher",
      sessionId: id,
    });
  }
  return row;
}

export function touchSession(db: Db, id: number) {
  return db.query(`update sessions set updated_at = now() where id = $1`, [id]);
}

// ── Messages and reflections ───────────────────────────────────────────────

export function listMessages(db: Db, sessionId: number) {
  return rows<MessageRow>(db, `select * from messages where session_id = $1 order by id`, [
    sessionId,
  ]);
}

export function listReflections(db: Db, opts: { sessionId?: number; limit?: number } = {}) {
  return opts.sessionId
    ? rows<ReflectionRow>(db, `select * from reflections where session_id = $1 order by id`, [
        opts.sessionId,
      ])
    : rows<ReflectionRow>(db, `select * from reflections order by id desc limit $1`, [
        opts.limit ?? 50,
      ]);
}

// ── Knowledge ───────────────────────────────────────────────────────────────

/**
 * accepted: what the agent may retrieve. visible: everything not rejected,
 * for views that show proposals as tentative. all: includes rejected.
 */
export type Scope = "accepted" | "visible" | "all";

const scoped = (scope: Scope, alias = "") => {
  const col = `${alias}review_status`;
  if (scope === "accepted") return `${col} = 'accepted'`;
  if (scope === "visible") return `${col} <> 'rejected'`;
  return "true";
};

export const listConcepts = (db: Db, scope: Scope = "visible") =>
  rows<ConceptRow>(db, `select * from concepts where ${scoped(scope)} order by mentions desc, id`);

export const listRelations = (db: Db, scope: Scope = "visible") =>
  rows<RelationRow>(db, `select * from relations where ${scoped(scope)} order by id`);

/** Current version of each line of inquiry, retired ones excluded. */
export const listCurrentHypotheses = (db: Db, scope: Scope = "visible") =>
  rows<HypothesisRow>(
    db,
    `select * from hypotheses
     where status = 'current' and stance <> 'retired' and ${scoped(scope)}
     order by id desc`,
  );

export const listAllHypotheses = (db: Db) =>
  rows<HypothesisRow>(db, `select * from hypotheses order by lineage_id desc, version, id`);

export const listQuestions = (db: Db, status?: "open" | "resolved", scope: Scope = "visible") =>
  status
    ? rows<QuestionRow>(
        db,
        `select * from questions where status = $1 and ${scoped(scope)} order by id`,
        [status],
      )
    : rows<QuestionRow>(db, `select * from questions where ${scoped(scope)} order by id`);

export const listContradictions = (db: Db, scope: Scope = "visible") =>
  rows<ContradictionRow>(
    db,
    `select * from contradictions where ${scoped(scope)} order by id desc`,
  );

export const listProcedures = (db: Db, scope: Scope = "visible") =>
  rows<ProcedureRow>(db, `select * from procedures where ${scoped(scope)} order by id desc`);

export const listSelfModel = (db: Db, scope: Scope = "visible") =>
  rows<SelfModelRow>(db, `select * from self_model where ${scoped(scope)} order by id`);

export const listClaims = (db: Db, opts: { scope?: Scope; sessionId?: number } = {}) =>
  opts.sessionId
    ? rows<ClaimRow>(
        db,
        `select * from claims where session_id = $1 and ${scoped(opts.scope ?? "visible")} order by id`,
        [opts.sessionId],
      )
    : rows<ClaimRow>(
        db,
        `select * from claims where ${scoped(opts.scope ?? "visible")} order by id desc`,
      );

export const listEvents = (db: Db, limit = 200) =>
  rows<EventRow>(db, `select * from events order by id desc limit $1`, [limit]);

export const listSessionEvents = (db: Db, sessionId: number) =>
  rows<EventRow>(db, `select * from events where session_id = $1 order by id`, [sessionId]);

export const listEvaluationRuns = (db: Db, suite?: string) =>
  suite
    ? rows<EvaluationRunRow>(db, `select * from evaluation_runs where suite = $1 order by id`, [
        suite,
      ])
    : rows<EvaluationRunRow>(db, `select * from evaluation_runs order by id`);

/** Everything waiting for a researcher's decision. */
const PENDING_SQL = [
  "concepts",
  "hypotheses",
  "questions",
  "contradictions",
  "procedures",
  "self_model",
  "claims",
]
  .map((t) => `(select count(*)::int from ${t} where review_status = 'proposed')`)
  .concat(
    `(select count(*)::int from questions where proposed_resolution is not null and status = 'open')`,
  )
  .join(" + ");

export async function getStats(db: Db): Promise<LabStats> {
  const r = await one<LabStats>(
    db,
    `select
      (select count(*)::int from sessions) as sessions,
      (select count(*)::int from messages) as messages,
      (select count(*)::int from reflections) as reflections,
      (select count(*)::int from reflections where kind = 'consolidation') as consolidations,
      (select count(*)::int from concepts where review_status = 'accepted') as concepts,
      (select count(*)::int from relations where review_status = 'accepted') as relations,
      (select count(*)::int from hypotheses where status = 'current' and review_status = 'accepted') as hypotheses,
      (select count(*)::int from hypotheses where version > 1 and review_status = 'accepted') as revisions,
      (select count(*)::int from questions where status = 'open' and review_status = 'accepted') as "openQuestions",
      (select count(*)::int from contradictions where status = 'open' and review_status = 'accepted') as contradictions,
      (select count(*)::int from procedures where review_status = 'accepted') as procedures,
      (select count(*)::int from claims where review_status = 'accepted') as claims,
      (${PENDING_SQL}) as pending`,
  );
  return r!;
}
