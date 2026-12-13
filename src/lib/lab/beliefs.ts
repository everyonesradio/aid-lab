import "server-only";

import type { Db } from "@/lib/db/driver";

import { rows } from "./repo";
import type { ClaimRow, ConceptRow, HypothesisRow, RelationRow } from "./types";

/*
 * What the lab held as accepted at a moment in the past (ADR 0006).
 *
 * A record was held at t when it had been accepted by t and had not yet been
 * superseded or rejected: accepted_at <= t < superseded_at. The database sets
 * both dates, so this is a read over the same rows the rest of the lab uses.
 * Questions, contradictions, procedures and the self-model carry no dates yet
 * and are not part of the answer.
 */

export interface Beliefs {
  at: string;
  concepts: ConceptRow[];
  hypotheses: HypothesisRow[];
  claims: ClaimRow[];
  relations: RelationRow[];
}

const HELD = `accepted_at is not null and accepted_at <= $1 and (superseded_at is null or superseded_at > $1)`;

export async function beliefsAt(db: Db, at: Date): Promise<Beliefs> {
  const t = at.toISOString();
  const [concepts, hypotheses, claims, relations] = await Promise.all([
    rows<ConceptRow>(db, `select * from concepts where ${HELD} order by mentions desc, id`, [t]),
    // A retired version is a decision to stop holding the line of inquiry.
    rows<HypothesisRow>(
      db,
      `select * from hypotheses where ${HELD} and stance <> 'retired' order by lineage_id desc, version`,
      [t],
    ),
    rows<ClaimRow>(db, `select * from claims where ${HELD} order by id desc`, [t]),
    rows<RelationRow>(db, `select * from relations where ${HELD} order by id`, [t]),
  ]);
  return { at: t, concepts, hypotheses, claims, relations };
}

/**
 * Reads an "as of" value from a URL. A bare date means the end of that day in
 * UTC, so "2026-11-03" includes everything accepted on the 3rd. Anything that
 * isn't a valid date gives null, and the page shows the present.
 */
export function parseAsOf(value: string | undefined | null): Date | null {
  if (!value) return null;
  const v = value.trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T23:59:59.999Z`) : new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  // Round-trip check: rejects dates like 2026-02-31 that JS would roll over.
  if (/^\d{4}-\d{2}-\d{2}$/.test(v) && d.toISOString().slice(0, 10) !== v) return null;
  return d;
}

/** The date part for a date input, in UTC to match parseAsOf. */
export const asOfValue = (d: Date) => d.toISOString().slice(0, 10);
