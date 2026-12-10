import "server-only";

import type { Db } from "@/lib/db/driver";

import {
  insertHypothesis,
  reviseHypothesis,
  revisionDelta,
  tableFor,
  upsertConceptAccepted,
} from "./knowledge";
import { parseRef, ref, refsIn, type RefKind } from "./refs";
import { logEvent, one, rows } from "./repo";
import type { ClaimRow, HypothesisRow, QuestionRow, ReflectionRow, ReviewStatus } from "./types";

/*
 * The researcher's side of PRD FR-07, FR-10 and FR-12: accept, edit, reject or
 * defer what the model proposed; save artifacts directly; delete anything.
 * Every action is logged with actor = 'researcher'.
 */

export class ReviewError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type ReviewAction = "accept" | "reject" | "defer";

const REVIEWABLE: RefKind[] = [
  "concept",
  "hypothesis",
  "question",
  "contradiction",
  "procedure",
  "self_model",
  "claim",
];

function target(code: string) {
  const parsed = parseRef(code);
  if (!parsed || !REVIEWABLE.includes(parsed.kind)) {
    throw new ReviewError(`${code} is not a reviewable record.`);
  }
  return { ...parsed, table: tableFor(parsed.kind)!, code: ref(parsed.kind, parsed.id) };
}

async function load<T = Record<string, unknown>>(db: Db, table: string, id: number) {
  const row = await one<T>(db, `select * from ${table} where id = $1`, [id]);
  if (!row) throw new ReviewError("Record not found.", 404);
  return row;
}

async function setStatus(db: Db, table: string, id: number, status: ReviewStatus) {
  await db.query(`update ${table} set review_status = $2, reviewed_at = now() where id = $1`, [
    id,
    status,
  ]);
}

async function isAccepted(db: Db, code: string): Promise<boolean> {
  const p = parseRef(code);
  const table = p && tableFor(p.kind);
  if (!p || !table) return false;
  const hit = await db.query(
    `select 1 from ${table} where id = $1 and review_status = 'accepted'`,
    [p.id],
  );
  return hit.length > 0;
}

/** A proposed relation becomes accepted once both of its ends are. */
async function settleRelations(db: Db, code: string) {
  const rels = await rows<{ id: number; source_ref: string; target_ref: string }>(
    db,
    `select id, source_ref, target_ref from relations
     where review_status = 'proposed' and (source_ref = $1 or target_ref = $1)`,
    [code],
  );
  for (const r of rels) {
    if ((await isAccepted(db, r.source_ref)) && (await isAccepted(db, r.target_ref))) {
      await setStatus(db, "relations", r.id, "accepted");
    }
  }
}

export interface ReviewResult {
  code: string;
  action: ReviewAction;
  status: ReviewStatus;
  /** What was decided: the record itself, or a proposed question resolution. */
  subject: "record" | "resolution";
}

export async function reviewRecord(
  db: Db,
  code: string,
  action: ReviewAction,
  opts: { note?: string } = {},
): Promise<ReviewResult> {
  return db.transaction(async (tx) => {
    const t = target(code);
    const row = await load<Record<string, unknown> & { review_status: ReviewStatus }>(
      tx,
      t.table,
      t.id,
    );

    // An accepted question can carry a separate proposal: a resolution.
    if (
      t.kind === "question" &&
      row.review_status === "accepted" &&
      (row as unknown as QuestionRow).proposed_resolution
    ) {
      const q = row as unknown as QuestionRow;
      if (action === "accept") {
        await tx.query(
          `update questions set status = 'resolved', resolution = proposed_resolution, proposed_resolution = null where id = $1`,
          [t.id],
        );
      } else if (action === "reject") {
        await tx.query(`update questions set proposed_resolution = null where id = $1`, [t.id]);
      }
      await logEvent(tx, {
        type: action === "accept" ? "question.resolved" : `review.${action}ed`,
        actor: "researcher",
        summary:
          action === "accept"
            ? q.proposed_resolution!
            : `Resolution of ${t.code} ${action === "reject" ? "rejected" : "deferred"}`,
        ref: t.code,
        sessionId: q.session_id,
        data: { subject: "resolution", note: opts.note ?? null },
      });
      return { code: t.code, action, status: "accepted", subject: "resolution" };
    }

    if (row.review_status === "accepted" && action !== "reject") {
      return { code: t.code, action, status: "accepted", subject: "record" };
    }

    const status: ReviewStatus =
      action === "accept" ? "accepted" : action === "reject" ? "rejected" : "deferred";

    if (t.kind === "hypothesis") {
      const h = row as unknown as HypothesisRow;
      if (action === "accept" && h.status === "candidate") {
        const previous = h.supersedes_id
          ? await one<HypothesisRow>(tx, `select * from hypotheses where id = $1`, [
              h.supersedes_id,
            ])
          : null;
        if (previous && previous.status !== "current") {
          throw new ReviewError(
            `${ref("hypothesis", previous.id)} has already been replaced by another version. Reject this candidate or edit the current version instead.`,
            409,
          );
        }
        if (previous) {
          await tx.query(`update hypotheses set status = 'superseded' where id = $1`, [
            previous.id,
          ]);
        }
        await tx.query(`update hypotheses set status = 'current' where id = $1`, [h.id]);
        if (previous) {
          await logEvent(tx, {
            type: "hypothesis.revised",
            actor: "researcher",
            summary: `${ref("hypothesis", previous.id)} → v${h.version}: ${h.revision_note ?? ""}`,
            ref: t.code,
            sessionId: h.session_id,
            reflectionId: h.reflection_id,
            data: revisionDelta(previous, h),
          });
        }
      }
    }

    await setStatus(tx, t.table, t.id, status);
    if (status === "accepted") await settleRelations(tx, t.code);
    if (status === "rejected") {
      await tx.query(
        `update relations set review_status = 'rejected', reviewed_at = now()
         where source_ref = $1 or target_ref = $1`,
        [t.code],
      );
    }

    await logEvent(tx, {
      type: `review.${action === "accept" ? "accepted" : action === "reject" ? "rejected" : "deferred"}`,
      actor: "researcher",
      summary: `${t.code} ${status}${opts.note ? `: ${opts.note}` : ""}`,
      ref: t.code,
      sessionId: (row.session_id as number | null | undefined) ?? null,
      reflectionId: (row.reflection_id as number | null | undefined) ?? null,
      data: { from: row.review_status, to: status, note: opts.note ?? null },
    });
    return { code: t.code, action, status, subject: "record" };
  });
}

/** Accept or reject everything a reflection proposed that is still open. */
export async function reviewReflection(
  db: Db,
  reflectionId: number,
  action: ReviewAction,
): Promise<ReviewResult[]> {
  const reflection = await one<ReflectionRow>(db, `select * from reflections where id = $1`, [
    reflectionId,
  ]);
  if (!reflection) throw new ReviewError("Reflection not found.", 404);
  const codes = await pendingFor(db, reflectionId);
  const results: ReviewResult[] = [];
  for (const code of codes) {
    try {
      results.push(await reviewRecord(db, code, action));
    } catch (err) {
      if (!(err instanceof ReviewError) || err.status !== 409) throw err;
    }
  }
  if (action === "accept") {
    // Connections between records that were already accepted.
    const rels = await rows<{ id: number; source_ref: string; target_ref: string }>(
      db,
      `select id, source_ref, target_ref from relations where reflection_id = $1 and review_status = 'proposed'`,
      [reflectionId],
    );
    for (const r of rels) {
      if ((await isAccepted(db, r.source_ref)) && (await isAccepted(db, r.target_ref))) {
        await setStatus(db, "relations", r.id, "accepted");
      }
    }
  } else if (action === "reject") {
    await db.query(
      `update relations set review_status = 'rejected', reviewed_at = now()
       where reflection_id = $1 and review_status = 'proposed'`,
      [reflectionId],
    );
  }
  return results;
}

/** Codes of records still waiting on a decision, proposed by one reflection. */
export async function pendingFor(db: Db, reflectionId: number): Promise<string[]> {
  const out: string[] = [];
  const kinds: RefKind[] = [
    "concept",
    "hypothesis",
    "question",
    "contradiction",
    "procedure",
    "self_model",
  ];
  for (const kind of kinds) {
    const ids = await rows<{ id: number }>(
      db,
      `select id from ${tableFor(kind)} where reflection_id = $1 and review_status in ('proposed', 'deferred') order by id`,
      [reflectionId],
    );
    out.push(...ids.map((r) => ref(kind, r.id)));
  }
  const reflection = await one<ReflectionRow>(db, `select * from reflections where id = $1`, [
    reflectionId,
  ]);
  if (reflection?.kind === "consolidation") {
    const resolved = refsIn(
      JSON.stringify(
        (reflection.output as { resolved_questions?: unknown[] }).resolved_questions ?? [],
      ),
    ).filter((c) => c.startsWith("Q-"));
    for (const code of resolved) {
      const q = await one<QuestionRow>(
        db,
        `select * from questions where id = $1 and review_status = 'accepted' and proposed_resolution is not null`,
        [parseRef(code)!.id],
      );
      if (q && !out.includes(code)) out.push(code);
    }
  }
  return out;
}

// ── Editing ────────────────────────────────────────────────────────────────

export interface RecordPatch {
  name?: string;
  description?: string;
  statement?: string;
  confidence?: number;
  stance?: HypothesisRow["stance"];
  text?: string;
  title?: string;
  note?: string;
}

const EDITABLE: Partial<Record<RefKind, (keyof RecordPatch)[]>> = {
  concept: ["name", "description"],
  question: ["text"],
  contradiction: ["description"],
  procedure: ["title", "description"],
  self_model: ["text"],
  claim: ["statement"],
};

/**
 * Edits a record. Editing a proposal also accepts it: the researcher has
 * read it and decided what it should say. An accepted hypothesis is never
 * edited in place; the edit becomes a new version written by the researcher.
 */
export async function editRecord(db: Db, code: string, patch: RecordPatch) {
  return db.transaction(async (tx) => {
    const t = target(code);
    const row = await load<Record<string, unknown> & { review_status: ReviewStatus }>(
      tx,
      t.table,
      t.id,
    );

    if (t.kind === "hypothesis") {
      const h = row as unknown as HypothesisRow;
      const next = {
        statement: patch.statement?.trim() || h.statement,
        confidence: patch.confidence ?? h.confidence,
        stance: patch.stance ?? h.stance,
      };
      if (h.review_status === "accepted") {
        if (h.status !== "current") {
          throw new ReviewError("Only the current version of a hypothesis can be revised.", 409);
        }
        const revised = await reviseHypothesis(
          tx,
          h,
          { ...next, note: patch.note?.trim() || "Revised by the researcher.", source: "user" },
          { reflectionId: null, sessionId: h.session_id, accepted: true },
        );
        await settleRelations(tx, ref("hypothesis", revised.id));
        return { code: ref("hypothesis", revised.id), revisedFrom: t.code };
      }
      await tx.query(
        `update hypotheses set statement = $2, confidence = $3, stance = $4 where id = $1`,
        [h.id, next.statement, Math.min(1, Math.max(0, next.confidence)), next.stance],
      );
      await logEvent(tx, {
        type: "record.edited",
        actor: "researcher",
        summary: `${t.code} edited before acceptance`,
        ref: t.code,
        sessionId: h.session_id,
        data: {
          before: { statement: h.statement, confidence: h.confidence, stance: h.stance },
          after: next,
        },
      });
      await reviewRecord(tx, t.code, "accept", { note: "accepted with edits" });
      return { code: t.code };
    }

    const fields = (EDITABLE[t.kind] ?? []).filter((f) => typeof patch[f] === "string");
    if (!fields.length) throw new ReviewError("Nothing to change.");
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const sets: string[] = [];
    const values: unknown[] = [t.id];
    for (const f of fields) {
      const value = String(patch[f]).trim();
      if (!value) throw new ReviewError(`${f} cannot be empty.`);
      before[f] = row[f];
      after[f] = value;
      values.push(value);
      sets.push(`${f} = $${values.length}`);
    }
    if (t.kind === "concept" || t.kind === "claim") sets.push("updated_at = now()");
    await tx.query(`update ${t.table} set ${sets.join(", ")} where id = $1`, values);
    await logEvent(tx, {
      type: "record.edited",
      actor: "researcher",
      summary: `${t.code} edited`,
      ref: t.code,
      sessionId: (row.session_id as number | null | undefined) ?? null,
      data: { before, after },
    });
    if (row.review_status !== "accepted") {
      await reviewRecord(tx, t.code, "accept", { note: "accepted with edits" });
    }
    return { code: t.code };
  });
}

// ── Deletion (FR-12) ───────────────────────────────────────────────────────

/**
 * Deletes a record and the relations that point at it. A hypothesis is
 * deleted with its whole lineage, so no orphaned versions remain. The event
 * keeps a snapshot so the log still says what was removed and by whom.
 */
export async function deleteRecord(db: Db, code: string) {
  return db.transaction(async (tx) => {
    const t = target(code);
    const row = await load(tx, t.table, t.id);
    let removed: string[] = [t.code];
    if (t.kind === "hypothesis") {
      const lineage = await rows<{ id: number }>(
        tx,
        `select id from hypotheses where lineage_id = $1`,
        [(row as unknown as HypothesisRow).lineage_id],
      );
      removed = lineage.map((l) => ref("hypothesis", l.id));
      await tx.query(`delete from hypotheses where lineage_id = $1`, [
        (row as unknown as HypothesisRow).lineage_id,
      ]);
    } else {
      await tx.query(`delete from ${t.table} where id = $1`, [t.id]);
    }
    await tx.query(
      `delete from relations where source_ref = any($1::text[]) or target_ref = any($1::text[])`,
      [removed],
    );
    await logEvent(tx, {
      type: "record.deleted",
      actor: "researcher",
      summary: `${removed.join(", ")} deleted`,
      ref: t.code,
      data: { snapshot: row, removed },
    });
    return { removed };
  });
}

// ── Artifacts saved by the researcher (PRD workflow step 4) ────────────────

export type ArtifactKind =
  "observation" | "claim" | "conclusion" | "question" | "hypothesis" | "concept";

/**
 * The researcher saving something is itself the approval, so artifacts are
 * accepted on creation and immediately retrievable.
 */
export async function saveArtifact(
  db: Db,
  input: {
    sessionId: number;
    kind: ArtifactKind;
    text: string;
    name?: string;
    confidence?: number;
    messageId?: number | null;
    origin?: "user" | "agent";
  },
): Promise<{ code: string }> {
  const text = input.text.trim();
  if (!text) throw new ReviewError("Nothing to save.");
  const origin = input.origin ?? "user";
  return db.transaction(async (tx) => {
    let code: string;
    if (input.kind === "hypothesis") {
      const h = await insertHypothesis(
        tx,
        {
          statement: text,
          rationale: input.messageId ? `Saved from ${ref("message", input.messageId)}.` : null,
          confidence: input.confidence ?? 0.5,
          source: origin,
        },
        { reflectionId: null, sessionId: input.sessionId, accepted: true },
      );
      code = ref("hypothesis", h.id);
    } else if (input.kind === "question") {
      const q = (await one<QuestionRow>(
        tx,
        `insert into questions (text, origin, session_id, review_status, reviewed_at)
         values ($1, $2, $3, 'accepted', now()) returning *`,
        [text, origin === "user" ? "user" : "agent", input.sessionId],
      ))!;
      code = ref("question", q.id);
    } else if (input.kind === "concept") {
      const name = (input.name ?? text).trim().slice(0, 120);
      const description = input.name ? text : "";
      code = await upsertConceptAccepted(tx, { name, description });
    } else {
      const k = (await one<ClaimRow>(
        tx,
        `insert into claims (kind, statement, origin, source, message_id, session_id, review_status, reviewed_at)
         values ($1,$2,$3,$4,$5,$6,'accepted', now()) returning *`,
        [
          input.kind,
          text,
          origin,
          input.messageId ? ref("message", input.messageId) : null,
          input.messageId ?? null,
          input.sessionId,
        ],
      ))!;
      code = ref("claim", k.id);
    }
    await logEvent(tx, {
      type: "artifact.saved",
      actor: "researcher",
      summary: `${input.kind}: ${text.slice(0, 160)}`,
      ref: code,
      sessionId: input.sessionId,
      data: {
        kind: input.kind,
        origin,
        source: input.messageId ? ref("message", input.messageId) : null,
      },
    });
    return { code };
  });
}
