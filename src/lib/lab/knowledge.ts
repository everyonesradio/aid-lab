import "server-only";

import type { Db } from "@/lib/db/driver";

import { parseRef, ref, slugify, type RefKind } from "./refs";
import { logEvent, one, rows } from "./repo";
import type { Consolidation, Extraction } from "./schemas";
import type { ConceptRow, HypothesisRow, QuestionRow, ReflectionRow } from "./types";

/*
 * Everything in this file writes model output as *proposals*
 * (review_status = 'proposed'). Nothing here changes what the agent will
 * retrieve until a researcher accepts it in review.ts (PRD FR-07).
 */

const LIMITS = { concepts: 6, relations: 6, hypotheses: 3, questions: 3, contradictions: 3 };

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0.5));
const TABLE: Partial<Record<RefKind, string>> = {
  concept: "concepts",
  hypothesis: "hypotheses",
  question: "questions",
  contradiction: "contradictions",
  procedure: "procedures",
  self_model: "self_model",
  claim: "claims",
};

export const tableFor = (kind: RefKind) => TABLE[kind];

/** Normalized code if the record exists, else null. */
export async function resolveRef(db: Db, code: string): Promise<string | null> {
  const parsed = parseRef(code);
  if (!parsed) return null;
  const table = TABLE[parsed.kind];
  if (!table) return null;
  const hit = await db.query(
    `select 1 from ${table} where id = $1 and review_status <> 'rejected'`,
    [parsed.id],
  );
  return hit.length ? ref(parsed.kind, parsed.id) : null;
}

async function insertReflection(
  db: Db,
  r: Omit<ReflectionRow, "id" | "created_at">,
): Promise<ReflectionRow> {
  return (await one<ReflectionRow>(
    db,
    `insert into reflections (session_id, message_id, kind, summary, provider, model, output)
     values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [r.session_id, r.message_id, r.kind, r.summary, r.provider, r.model, JSON.stringify(r.output)],
  ))!;
}

async function upsertConcept(
  db: Db,
  c: { name: string; description: string },
  ctx: { reflectionId: number; sessionId: number | null },
): Promise<{ concept: ConceptRow; created: boolean } | null> {
  const name = c.name.trim().slice(0, 120);
  const slug = slugify(name);
  if (!slug) return null;
  const existing = await one<ConceptRow>(db, `select * from concepts where slug = $1`, [slug]);
  if (existing) {
    const updated = (await one<ConceptRow>(
      db,
      `update concepts set mentions = mentions + 1, updated_at = now() where id = $1 returning *`,
      [existing.id],
    ))!;
    return { concept: updated, created: false };
  }
  const concept = (await one<ConceptRow>(
    db,
    `insert into concepts (slug, name, description, reflection_id) values ($1,$2,$3,$4) returning *`,
    [slug, name, c.description.trim(), ctx.reflectionId],
  ))!;
  await logEvent(db, {
    type: "concept.proposed",
    actor: "agent",
    summary: `Concept proposed: ${name}`,
    ref: ref("concept", concept.id),
    sessionId: ctx.sessionId,
    reflectionId: ctx.reflectionId,
  });
  return { concept, created: true };
}

/** A concept the researcher named: accepted on creation, or accepted if it was pending. */
export async function upsertConceptAccepted(
  db: Db,
  c: { name: string; description: string },
): Promise<string> {
  const slug = slugify(c.name);
  if (!slug) throw new Error("A concept needs a name.");
  const existing = await one<ConceptRow>(db, `select * from concepts where slug = $1`, [slug]);
  if (existing) {
    await db.query(
      `update concepts set mentions = mentions + 1, review_status = 'accepted', reviewed_at = now(),
         description = case when $2 = '' then description else $2 end, updated_at = now()
       where id = $1`,
      [existing.id, c.description.trim()],
    );
    return ref("concept", existing.id);
  }
  const row = (await one<{ id: number }>(
    db,
    `insert into concepts (slug, name, description, review_status, reviewed_at)
     values ($1,$2,$3,'accepted', now()) returning id`,
    [slug, c.name.trim(), c.description.trim()],
  ))!;
  return ref("concept", row.id);
}

async function insertRelation(
  db: Db,
  r: { source: string; target: string; relation: string; rationale: string },
  reflectionId: number,
): Promise<boolean> {
  if (r.source === r.target) return false;
  const res = await db.query(
    `insert into relations (source_ref, target_ref, relation, rationale, reflection_id)
     values ($1,$2,$3,$4,$5) on conflict do nothing returning id`,
    [r.source, r.target, r.relation.trim().toLowerCase().slice(0, 80), r.rationale, reflectionId],
  );
  return res.length > 0;
}

export async function insertHypothesis(
  db: Db,
  h: {
    statement: string;
    rationale: string | null;
    confidence: number;
    source: "user" | "agent";
    stance?: HypothesisRow["stance"];
  },
  ctx: { reflectionId: number | null; sessionId: number | null; accepted?: boolean },
): Promise<HypothesisRow> {
  const row = (await one<HypothesisRow>(
    db,
    `insert into hypotheses (statement, rationale, confidence, source, stance, session_id, reflection_id, review_status, reviewed_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
    [
      h.statement.trim(),
      h.rationale,
      clamp01(h.confidence),
      h.source,
      h.stance ?? "proposed",
      ctx.sessionId,
      ctx.reflectionId,
      ctx.accepted ? "accepted" : "proposed",
      ctx.accepted ? new Date().toISOString() : null,
    ],
  ))!;
  await db.query(`update hypotheses set lineage_id = id where id = $1`, [row.id]);
  row.lineage_id = row.id;
  await logEvent(db, {
    type: "hypothesis.proposed",
    actor: h.source === "user" ? "researcher" : "agent",
    summary: h.statement.trim(),
    ref: ref("hypothesis", row.id),
    sessionId: ctx.sessionId,
    reflectionId: ctx.reflectionId,
    data: { confidence: row.confidence, source: h.source },
  });
  return row;
}

/**
 * Never edits the old row's content. A revision is a new row that points at
 * the version it would replace. As a proposal it is a 'candidate' and the
 * previous version stays current; accepted (or written by the researcher) it
 * becomes current and the previous version is marked superseded.
 */
export async function reviseHypothesis(
  db: Db,
  previous: HypothesisRow,
  next: {
    statement: string;
    confidence: number;
    stance: HypothesisRow["stance"];
    note: string;
    source?: "user" | "agent";
  },
  ctx: { reflectionId: number | null; sessionId: number | null; accepted?: boolean },
): Promise<HypothesisRow> {
  if (ctx.accepted) {
    await db.query(`update hypotheses set status = 'superseded' where id = $1`, [previous.id]);
  }
  const row = (await one<HypothesisRow>(
    db,
    `insert into hypotheses
       (lineage_id, version, statement, rationale, confidence, stance, source, supersedes_id, revision_note,
        session_id, reflection_id, status, review_status, reviewed_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning *`,
    [
      previous.lineage_id,
      previous.version + 1,
      next.statement.trim(),
      previous.rationale,
      clamp01(next.confidence),
      next.stance,
      next.source ?? previous.source,
      previous.id,
      next.note,
      ctx.sessionId,
      ctx.reflectionId,
      ctx.accepted ? "current" : "candidate",
      ctx.accepted ? "accepted" : "proposed",
      ctx.accepted ? new Date().toISOString() : null,
    ],
  ))!;
  const from = ref("hypothesis", previous.id);
  await logEvent(db, {
    type: ctx.accepted ? "hypothesis.revised" : "hypothesis.revision_proposed",
    actor: next.source === "user" ? "researcher" : "agent",
    summary: `${from} → v${row.version}: ${next.note}`,
    ref: ref("hypothesis", row.id),
    sessionId: ctx.sessionId,
    reflectionId: ctx.reflectionId,
    data: revisionDelta(previous, row),
  });
  return row;
}

export function revisionDelta(previous: HypothesisRow, row: HypothesisRow) {
  return {
    from: ref("hypothesis", previous.id),
    confidence: [previous.confidence, row.confidence],
    delta: Number((row.confidence - previous.confidence).toFixed(2)),
    stance: [previous.stance, row.stance],
    statementChanged: previous.statement.trim() !== row.statement.trim(),
  };
}

async function insertQuestion(
  db: Db,
  text: string,
  ctx: { reflectionId: number; sessionId: number | null },
): Promise<QuestionRow | null> {
  const clean = text.trim();
  if (!clean) return null;
  const dupe = await db.query(`select 1 from questions where lower(text) = lower($1)`, [clean]);
  // A rejected duplicate stays rejected; the model does not get to re-ask it.
  if (dupe.length) return null;
  const q = (await one<QuestionRow>(
    db,
    `insert into questions (text, origin, session_id, reflection_id) values ($1,'agent',$2,$3) returning *`,
    [clean, ctx.sessionId, ctx.reflectionId],
  ))!;
  await logEvent(db, {
    type: "question.proposed",
    actor: "agent",
    summary: clean,
    ref: ref("question", q.id),
    sessionId: ctx.sessionId,
    reflectionId: ctx.reflectionId,
  });
  return q;
}

async function insertContradiction(
  db: Db,
  c: { description: string; refs: string[] },
  ctx: { reflectionId: number; sessionId: number | null },
): Promise<string | null> {
  const valid = (await Promise.all(c.refs.map((r) => resolveRef(db, r)))).filter(
    (r): r is string => r !== null,
  );
  const row = (await one<{ id: number }>(
    db,
    `insert into contradictions (description, refs, session_id, reflection_id) values ($1,$2,$3,$4) returning id`,
    [c.description.trim(), JSON.stringify(valid), ctx.sessionId, ctx.reflectionId],
  ))!;
  const code = ref("contradiction", row.id);
  await logEvent(db, {
    type: "contradiction.proposed",
    actor: "agent",
    summary: c.description.trim(),
    ref: code,
    sessionId: ctx.sessionId,
    reflectionId: ctx.reflectionId,
    data: { refs: valid },
  });
  return code;
}

export interface Applied {
  reflection: ReflectionRow;
  /** Codes of every record this reflection proposed. */
  created: string[];
  reused: string[];
}

export async function applyExtraction(
  db: Db,
  input: {
    output: Extraction;
    sessionId: number;
    messageId: number;
    provider: string;
    model: string;
  },
): Promise<Applied> {
  return db.transaction(async (tx) => {
    const x = input.output;
    const reflection = await insertReflection(tx, {
      session_id: input.sessionId,
      message_id: input.messageId,
      kind: "extraction",
      summary: x.summary.trim() || "No summary returned.",
      provider: input.provider,
      model: input.model,
      output: x,
    });
    const ctx = { reflectionId: reflection.id, sessionId: input.sessionId };
    const created: string[] = [];
    const reused: string[] = [];

    // Concepts: resolve names (or codes) to records, creating new ones.
    const byName = new Map<string, string>();
    for (const c of x.concepts.slice(0, LIMITS.concepts)) {
      const res = await upsertConcept(tx, c, ctx);
      if (!res) continue;
      const code = ref("concept", res.concept.id);
      byName.set(slugify(c.name), code);
      (res.created ? created : reused).push(code);
    }
    const resolveConcept = async (nameOrCode: string): Promise<string | null> => {
      const asRef = await resolveRef(tx, nameOrCode);
      if (asRef?.startsWith("C-")) return asRef;
      const slug = slugify(nameOrCode);
      if (byName.has(slug)) return byName.get(slug)!;
      const hit = await one<{ id: number }>(tx, `select id from concepts where slug = $1`, [slug]);
      return hit ? ref("concept", hit.id) : null;
    };

    for (const r of x.relations.slice(0, LIMITS.relations)) {
      const [s, t] = [await resolveConcept(r.source), await resolveConcept(r.target)];
      if (s && t) await insertRelation(tx, { ...r, source: s, target: t }, reflection.id);
    }

    for (const h of x.hypotheses.slice(0, LIMITS.hypotheses)) {
      const target = h.revises ? parseRef(h.revises) : null;
      const previous =
        target?.kind === "hypothesis"
          ? await one<HypothesisRow>(
              tx,
              `select * from hypotheses where id = $1 and status = 'current'`,
              [target.id],
            )
          : null;
      const row = previous
        ? await reviseHypothesis(
            tx,
            previous,
            {
              statement: h.statement,
              confidence: h.confidence,
              stance: previous.stance === "retired" ? "proposed" : previous.stance,
              note: h.rationale,
              source: "agent",
            },
            ctx,
          )
        : await insertHypothesis(tx, { ...h, source: "agent" }, ctx);
      const code = ref("hypothesis", row.id);
      created.push(code);
      for (const name of h.concepts) {
        const c = await resolveConcept(name);
        if (c)
          await insertRelation(
            tx,
            { source: code, target: c, relation: "involves", rationale: "" },
            reflection.id,
          );
      }
    }

    for (const q of x.questions.slice(0, LIMITS.questions)) {
      const row = await insertQuestion(tx, q.text, ctx);
      if (row) created.push(ref("question", row.id));
    }

    for (const c of x.contradictions.slice(0, LIMITS.contradictions)) {
      const code = await insertContradiction(tx, c, ctx);
      if (code) created.push(code);
    }

    await logEvent(tx, {
      type: "reflection.extraction",
      actor: "agent",
      summary: reflection.summary,
      ref: ref("reflection", reflection.id),
      sessionId: input.sessionId,
      reflectionId: reflection.id,
      data: { created, reused, model: input.model },
    });
    return { reflection, created, reused };
  });
}

export async function applyConsolidation(
  db: Db,
  input: { output: Consolidation; sessionId: number; provider: string; model: string },
): Promise<Applied> {
  return db.transaction(async (tx) => {
    const x = input.output;
    const reflection = await insertReflection(tx, {
      session_id: input.sessionId,
      message_id: null,
      kind: "consolidation",
      summary: x.summary.trim() || "No summary returned.",
      provider: input.provider,
      model: input.model,
      output: x,
    });
    const ctx = { reflectionId: reflection.id, sessionId: input.sessionId };
    const created: string[] = [];

    for (const c of x.connections.slice(0, 12)) {
      const [s, t] = [await resolveRef(tx, c.source), await resolveRef(tx, c.target)];
      if (s && t && (await insertRelation(tx, { ...c, source: s, target: t }, reflection.id))) {
        await logEvent(tx, {
          type: "connection.proposed",
          actor: "agent",
          summary: `${s} ${c.relation} ${t}: ${c.rationale}`,
          ref: s,
          sessionId: input.sessionId,
          reflectionId: reflection.id,
          data: { source: s, target: t },
        });
      }
    }

    for (const r of x.revisions.slice(0, 10)) {
      const target = parseRef(r.hypothesis);
      if (target?.kind !== "hypothesis") continue;
      const previous = await one<HypothesisRow>(
        tx,
        `select * from hypotheses where id = $1 and status = 'current'`,
        [target.id],
      );
      if (!previous) continue;
      const changed =
        previous.statement.trim() !== r.statement.trim() ||
        Math.abs(previous.confidence - clamp01(r.confidence)) >= 0.01 ||
        previous.stance !== r.stance;
      if (!changed) continue;
      const row = await reviseHypothesis(tx, previous, { ...r, source: "agent" }, ctx);
      created.push(ref("hypothesis", row.id));
    }

    for (const c of x.contradictions.slice(0, 5)) {
      const code = await insertContradiction(tx, c, ctx);
      if (code) created.push(code);
    }

    for (const q of x.questions.slice(0, 5)) {
      const row = await insertQuestion(tx, q.text, ctx);
      if (row) created.push(ref("question", row.id));
    }

    for (const rq of x.resolved_questions.slice(0, 5)) {
      const target = parseRef(rq.question);
      if (target?.kind !== "question") continue;
      const res = await rows<{ id: number }>(
        tx,
        `update questions set proposed_resolution = $2 where id = $1 and status = 'open' returning id`,
        [target.id, rq.resolution],
      );
      if (res.length) {
        created.push(ref("question", target.id));
        await logEvent(tx, {
          type: "question.resolution_proposed",
          actor: "agent",
          summary: rq.resolution,
          ref: ref("question", target.id),
          sessionId: input.sessionId,
          reflectionId: reflection.id,
        });
      }
    }

    for (const p of x.procedures.slice(0, 3)) {
      const row = (await one<{ id: number }>(
        tx,
        `insert into procedures (title, description, session_id, reflection_id) values ($1,$2,$3,$4) returning id`,
        [p.title.trim(), p.description.trim(), input.sessionId, reflection.id],
      ))!;
      const code = ref("procedure", row.id);
      created.push(code);
      await logEvent(tx, {
        type: "procedure.proposed",
        actor: "agent",
        summary: p.title.trim(),
        ref: code,
        sessionId: input.sessionId,
        reflectionId: reflection.id,
      });
    }

    for (const s of x.self_model.slice(0, 4)) {
      const row = (await one<{ id: number }>(
        tx,
        `insert into self_model (kind, text, origin, reflection_id) values ($1,$2,'reflection',$3) returning id`,
        [s.kind, s.text.trim(), reflection.id],
      ))!;
      const code = ref("self_model", row.id);
      created.push(code);
      await logEvent(tx, {
        type: "self_model.proposed",
        actor: "agent",
        summary: `${s.kind}: ${s.text.trim()}`,
        ref: code,
        sessionId: input.sessionId,
        reflectionId: reflection.id,
      });
    }

    await logEvent(tx, {
      type: "reflection.consolidation",
      actor: "agent",
      summary: reflection.summary,
      ref: ref("reflection", reflection.id),
      sessionId: input.sessionId,
      reflectionId: reflection.id,
      data: { created, model: input.model },
    });
    return { reflection, created, reused: [] };
  });
}
