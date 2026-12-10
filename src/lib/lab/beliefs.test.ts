import { beforeEach, describe, expect, it } from "vitest";

import { createDb, type Db } from "@/lib/db/driver";

import { beliefsAt, parseAsOf } from "./beliefs";
import { parseRef, ref } from "./refs";
import { createSession, one } from "./repo";
import { editRecord, reviewRecord, saveArtifact } from "./review";
import { migrate } from "./store";
import type { ClaimRow, HypothesisRow } from "./types";

let db: Db;
let sessionId: number;

beforeEach(async () => {
  db = await createDb("ephemeral");
  await migrate(db);
  sessionId = (await createSession(db, { title: "Beliefs" })).id;
});

const idOf = (code: string) => parseRef(code)!.id;
const at = (iso: string) => new Date(iso);

/** Pins a record's dates so assertions don't depend on the clock. */
async function pin(table: string, id: number, accepted: string | null, superseded: string | null) {
  await db.query(`update ${table} set accepted_at = $2, superseded_at = $3 where id = $1`, [
    id,
    accepted,
    superseded,
  ]);
}

describe("belief dates", () => {
  it("are set when a record is accepted, in the same transaction as the decision", async () => {
    const { code } = await saveArtifact(db, {
      sessionId,
      kind: "claim",
      text: "Memory is not learning.",
    });
    const row = (await one<ClaimRow>(db, `select * from claims where id = $1`, [idOf(code)]))!;
    expect(row.accepted_at).not.toBeNull();
    expect(row.accepted_at).toBe(row.reviewed_at);
    expect(row.superseded_at).toBeNull();
  });

  it("leave a proposal undated until it is accepted", async () => {
    await db.query(
      `insert into claims (kind, statement, origin, session_id) values ('claim', 'Proposed', 'agent', $1)`,
      [sessionId],
    );
    const proposed = (await one<ClaimRow>(db, `select * from claims order by id desc limit 1`))!;
    expect(proposed.accepted_at).toBeNull();
    await reviewRecord(db, ref("claim", proposed.id), "accept");
    const accepted = (await one<ClaimRow>(db, `select * from claims where id = $1`, [
      proposed.id,
    ]))!;
    expect(accepted.accepted_at).not.toBeNull();
  });

  it("close when an accepted record is rejected later", async () => {
    const { code } = await saveArtifact(db, { sessionId, kind: "observation", text: "Seen once." });
    await reviewRecord(db, code, "reject");
    const row = (await one<ClaimRow>(db, `select * from claims where id = $1`, [idOf(code)]))!;
    expect(row.review_status).toBe("rejected");
    expect(row.superseded_at).not.toBeNull();
  });

  it("hand over from one hypothesis version to the next at the same instant", async () => {
    const { code } = await saveArtifact(db, {
      sessionId,
      kind: "hypothesis",
      text: "Continuity requires memory.",
      confidence: 0.6,
    });
    const { code: next } = await editRecord(db, code, { confidence: 0.3, note: "Counterexample." });
    const v1 = (await one<HypothesisRow>(db, `select * from hypotheses where id = $1`, [
      idOf(code),
    ]))!;
    const v2 = (await one<HypothesisRow>(db, `select * from hypotheses where id = $1`, [
      idOf(next),
    ]))!;
    expect(v1.status).toBe("superseded");
    expect(v1.superseded_at).not.toBeNull();
    expect(v1.superseded_at).toBe(v2.accepted_at);
    expect(v2.superseded_at).toBeNull();
  });

  it("are backfilled for records accepted before they existed", async () => {
    const { code } = await saveArtifact(db, { sessionId, kind: "claim", text: "Old claim." });
    await db.query(
      `update claims set accepted_at = null, reviewed_at = '2026-01-05T00:00:00Z' where id = $1`,
      [idOf(code)],
    );
    await migrate(db);
    const row = (await one<ClaimRow>(db, `select * from claims where id = $1`, [idOf(code)]))!;
    expect(row.accepted_at).toBe("2026-01-05T00:00:00.000Z");
  });
});

describe("beliefsAt", () => {
  it("returns what was held at each date, with each hypothesis version in its own period", async () => {
    const { code: h1 } = await saveArtifact(db, {
      sessionId,
      kind: "hypothesis",
      text: "Continuity requires memory.",
    });
    const { code: h2 } = await editRecord(db, h1, { confidence: 0.2, note: "Amnesia." });
    const { code: k } = await saveArtifact(db, { sessionId, kind: "claim", text: "A claim." });
    const { code: gone } = await saveArtifact(db, { sessionId, kind: "claim", text: "Retracted." });
    const { code: c } = await saveArtifact(db, { sessionId, kind: "concept", text: "Continuity" });

    await pin("hypotheses", idOf(h1), "2026-01-01T00:00:00Z", "2026-03-01T00:00:00Z");
    await pin("hypotheses", idOf(h2), "2026-03-01T00:00:00Z", null);
    await pin("claims", idOf(k), "2026-02-01T00:00:00Z", null);
    await pin("claims", idOf(gone), "2026-01-15T00:00:00Z", "2026-02-15T00:00:00Z");
    await pin("concepts", idOf(c), "2026-01-01T00:00:00Z", null);

    const codes = (b: Awaited<ReturnType<typeof beliefsAt>>) => [
      ...b.hypotheses.map((h) => ref("hypothesis", h.id)),
      ...b.claims.map((x) => ref("claim", x.id)),
      ...b.concepts.map((x) => ref("concept", x.id)),
    ];

    expect(codes(await beliefsAt(db, at("2025-12-31T00:00:00Z")))).toEqual([]);
    expect(codes(await beliefsAt(db, at("2026-01-20T00:00:00Z")))).toEqual([h1, gone, c]);
    expect(codes(await beliefsAt(db, at("2026-02-20T00:00:00Z")))).toEqual([h1, k, c]);
    // The handover instant belongs to the new version only.
    expect(codes(await beliefsAt(db, at("2026-03-01T00:00:00Z")))).toEqual([h2, k, c]);
  });

  it("includes relations accepted by the date", async () => {
    const { code: a } = await saveArtifact(db, { sessionId, kind: "concept", text: "Memory" });
    const { code: b } = await saveArtifact(db, { sessionId, kind: "concept", text: "Identity" });
    await db.query(
      `insert into relations (source_ref, target_ref, relation, review_status) values ($1, $2, 'supports', 'accepted')`,
      [a, b],
    );
    const rel = (await one<{ id: number }>(db, `select id from relations`))!;
    await pin("relations", rel.id, "2026-04-01T00:00:00Z", null);

    expect((await beliefsAt(db, at("2026-03-31T00:00:00Z"))).relations).toHaveLength(0);
    expect((await beliefsAt(db, at("2026-04-02T00:00:00Z"))).relations).toHaveLength(1);
  });

  it("never includes proposals, whatever their dates say", async () => {
    await db.query(
      `insert into claims (kind, statement, origin, session_id, accepted_at)
       values ('claim', 'Proposed', 'agent', $1, '2026-01-01T00:00:00Z')`,
      [sessionId],
    );
    // The database clears dates on anything that arrives unaccepted.
    const b = await beliefsAt(db, at("2026-06-01T00:00:00Z"));
    expect(b.claims.map((x) => x.statement)).not.toContain("Proposed");
  });
});

describe("parseAsOf", () => {
  it("reads a bare date as the end of that day in UTC", () => {
    expect(parseAsOf("2026-11-03")?.toISOString()).toBe("2026-11-03T23:59:59.999Z");
  });
  it("rejects anything that isn't a real date", () => {
    expect(parseAsOf("")).toBeNull();
    expect(parseAsOf("yesterday")).toBeNull();
    expect(parseAsOf("2026-02-31")).toBeNull();
  });
});
