import "server-only";

import type { Db } from "@/lib/db/driver";

import { parseRef, ref, type RefKind } from "./refs";
import { rows } from "./repo";
import type {
  ClaimRow,
  ConceptRow,
  ContradictionRow,
  HypothesisRow,
  ProcedureRow,
  QuestionRow,
  RelationRow,
  ReviewStatus,
  SelfModelRow,
} from "./types";

/** One record as the UI shows it: enough to read, review and trace it. */
export interface RecordView {
  code: string;
  kind: RefKind;
  title: string;
  body: string | null;
  status: ReviewStatus;
  reflectionId: number | null;
  sessionId: number | null;
  createdAt: string;
  /** What exactly is up for review: the record, or a proposed resolution. */
  subject: "record" | "resolution";
  hypothesis?: {
    version: number;
    confidence: number;
    stance: HypothesisRow["stance"];
    lifecycle: HypothesisRow["status"];
    supersedes: string | null;
    previous: { statement: string; confidence: number; stance: string } | null;
    note: string | null;
    source: HypothesisRow["source"];
  };
  origin?: string;
}

const conceptView = (c: ConceptRow): RecordView => ({
  code: ref("concept", c.id),
  kind: "concept",
  title: c.name,
  body: c.description || null,
  status: c.review_status,
  reflectionId: c.reflection_id,
  sessionId: null,
  createdAt: c.created_at,
  subject: "record",
});

function hypothesisView(h: HypothesisRow, prev?: HypothesisRow | null): RecordView {
  return {
    code: ref("hypothesis", h.id),
    kind: "hypothesis",
    title: h.statement,
    body: h.status === "candidate" ? h.revision_note : h.rationale,
    status: h.review_status,
    reflectionId: h.reflection_id,
    sessionId: h.session_id,
    createdAt: h.created_at,
    subject: "record",
    origin: h.source,
    hypothesis: {
      version: h.version,
      confidence: h.confidence,
      stance: h.stance,
      lifecycle: h.status,
      supersedes: h.supersedes_id ? ref("hypothesis", h.supersedes_id) : null,
      previous: prev
        ? { statement: prev.statement, confidence: prev.confidence, stance: prev.stance }
        : null,
      note: h.revision_note,
      source: h.source,
    },
  };
}

const questionView = (q: QuestionRow): RecordView =>
  q.review_status === "accepted" && q.proposed_resolution
    ? {
        code: ref("question", q.id),
        kind: "question",
        title: q.text,
        body: q.proposed_resolution,
        status: "proposed",
        reflectionId: q.reflection_id,
        sessionId: q.session_id,
        createdAt: q.created_at,
        subject: "resolution",
        origin: q.origin,
      }
    : {
        code: ref("question", q.id),
        kind: "question",
        title: q.text,
        body: q.status === "resolved" ? q.resolution : null,
        status: q.review_status,
        reflectionId: q.reflection_id,
        sessionId: q.session_id,
        createdAt: q.created_at,
        subject: "record",
        origin: q.origin,
      };

const contradictionView = (x: ContradictionRow): RecordView => ({
  code: ref("contradiction", x.id),
  kind: "contradiction",
  title: x.description,
  body: x.refs.length ? `Between ${x.refs.join(", ")}` : null,
  status: x.review_status,
  reflectionId: x.reflection_id,
  sessionId: x.session_id,
  createdAt: x.created_at,
  subject: "record",
});

const procedureView = (p: ProcedureRow): RecordView => ({
  code: ref("procedure", p.id),
  kind: "procedure",
  title: p.title,
  body: p.description,
  status: p.review_status,
  reflectionId: p.reflection_id,
  sessionId: p.session_id,
  createdAt: p.created_at,
  subject: "record",
});

const selfView = (a: SelfModelRow): RecordView => ({
  code: ref("self_model", a.id),
  kind: "self_model",
  title: a.text,
  body: null,
  status: a.review_status,
  reflectionId: a.reflection_id,
  sessionId: null,
  createdAt: a.created_at,
  subject: "record",
  origin: `${a.origin} · ${a.kind}`,
});

const claimView = (k: ClaimRow): RecordView => ({
  code: ref("claim", k.id),
  kind: "claim",
  title: k.statement,
  body: k.source ? `Source: ${k.source}` : null,
  status: k.review_status,
  reflectionId: k.reflection_id,
  sessionId: k.session_id,
  createdAt: k.created_at,
  subject: "record",
  origin: `${k.kind} · ${k.origin === "user" ? "researcher" : "agent"}`,
});

async function withPrevious(db: Db, hs: HypothesisRow[]) {
  const ids = hs.map((h) => h.supersedes_id).filter((x): x is number => x !== null);
  const prev = ids.length
    ? await rows<HypothesisRow>(db, `select * from hypotheses where id = any($1::int[])`, [ids])
    : [];
  const byId = new Map(prev.map((p) => [p.id, p]));
  return hs.map((h) => hypothesisView(h, h.supersedes_id ? byId.get(h.supersedes_id) : null));
}

/** Everything the given reflections proposed, in a stable order. */
export async function proposalsFor(db: Db, reflectionIds: number[]): Promise<RecordView[]> {
  if (!reflectionIds.length) return [];
  const ids = [reflectionIds];
  const where = `reflection_id = any($1::int[])`;
  const [concepts, hypotheses, questions, contradictions, procedures, self] = await Promise.all([
    rows<ConceptRow>(db, `select * from concepts where ${where} order by id`, ids),
    rows<HypothesisRow>(db, `select * from hypotheses where ${where} order by id`, ids),
    rows<QuestionRow>(db, `select * from questions where ${where} order by id`, ids),
    rows<ContradictionRow>(db, `select * from contradictions where ${where} order by id`, ids),
    rows<ProcedureRow>(db, `select * from procedures where ${where} order by id`, ids),
    rows<SelfModelRow>(db, `select * from self_model where ${where} order by id`, ids),
  ]);
  return [
    ...concepts.map(conceptView),
    ...(await withPrevious(db, hypotheses)),
    ...questions.map(questionView),
    ...contradictions.map(contradictionView),
    ...procedures.map(procedureView),
    ...self.map(selfView),
  ];
}

/**
 * Resolution proposals live on questions created elsewhere, so they are found
 * by state rather than by reflection.
 */
export async function pendingResolutions(db: Db): Promise<RecordView[]> {
  const qs = await rows<QuestionRow>(
    db,
    `select * from questions where review_status = 'accepted' and proposed_resolution is not null and status = 'open' order by id`,
  );
  return qs.map(questionView);
}

/** The review queue: every proposal still waiting, oldest first. */
export async function reviewQueue(db: Db, include: ReviewStatus[] = ["proposed"]) {
  const st = [include];
  const where = `review_status = any($1::text[])`;
  const [concepts, hypotheses, questions, contradictions, procedures, self] = await Promise.all([
    rows<ConceptRow>(db, `select * from concepts where ${where} order by id`, st),
    rows<HypothesisRow>(db, `select * from hypotheses where ${where} order by id`, st),
    rows<QuestionRow>(db, `select * from questions where ${where} order by id`, st),
    rows<ContradictionRow>(db, `select * from contradictions where ${where} order by id`, st),
    rows<ProcedureRow>(db, `select * from procedures where ${where} order by id`, st),
    rows<SelfModelRow>(db, `select * from self_model where ${where} order by id`, st),
  ]);
  const items = [
    ...concepts.map(conceptView),
    ...(await withPrevious(db, hypotheses)),
    ...questions.map(questionView),
    ...contradictions.map(contradictionView),
    ...procedures.map(procedureView),
    ...self.map(selfView),
  ];
  if (include.includes("proposed")) items.push(...(await pendingResolutions(db)));
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Look up any set of codes, e.g. the context an answer was given. */
export async function describeRefs(db: Db, codes: string[]): Promise<Record<string, RecordView>> {
  const by: Partial<Record<RefKind, number[]>> = {};
  for (const c of codes) {
    const p = parseRef(c);
    if (p) (by[p.kind] ??= []).push(p.id);
  }
  const out: RecordView[] = [];
  const q = <T>(table: string, ids?: number[]) =>
    ids?.length
      ? rows<T>(db, `select * from ${table} where id = any($1::int[])`, [ids])
      : Promise.resolve([] as T[]);
  const [c, h, qs, x, p, a, k] = await Promise.all([
    q<ConceptRow>("concepts", by.concept),
    q<HypothesisRow>("hypotheses", by.hypothesis),
    q<QuestionRow>("questions", by.question),
    q<ContradictionRow>("contradictions", by.contradiction),
    q<ProcedureRow>("procedures", by.procedure),
    q<SelfModelRow>("self_model", by.self_model),
    q<ClaimRow>("claims", by.claim),
  ]);
  out.push(...c.map(conceptView), ...(await withPrevious(db, h)));
  out.push(
    ...qs.map((r) => ({ ...questionView(r), status: r.review_status, subject: "record" as const })),
  );
  out.push(
    ...x.map(contradictionView),
    ...p.map(procedureView),
    ...a.map(selfView),
    ...k.map(claimView),
  );
  return Object.fromEntries(out.map((r) => [r.code, r]));
}

export {
  claimView,
  conceptView,
  contradictionView,
  hypothesisView,
  procedureView,
  questionView,
  selfView,
};

export type { RelationRow };
