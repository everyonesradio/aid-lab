import { beforeEach, describe, expect, it } from "vitest";

import { createDb, type Db } from "@/lib/db/driver";
import { createMockProvider } from "@/lib/models/mock";

import { runEvaluation } from "./evaluation";
import { getObservatory } from "./metrics";
import { mockFixtures } from "./mock-fixtures";
import { consolidateSession, runTurn } from "./pipeline";
import { parseRef, ref, refsIn } from "./refs";
import {
  createSession,
  getStats,
  listAllHypotheses,
  listEvents,
  listMessages,
  listQuestions,
  listClaims,
  listConcepts,
  listReflections,
  listSelfModel,
} from "./repo";
import { retrieveContext } from "./retrieval";
import { deleteRecord, editRecord, reviewRecord, reviewReflection, saveArtifact } from "./review";
import { migrate } from "./store";
import type { TurnEvent } from "./events";

const provider = createMockProvider(mockFixtures);
let db: Db;

async function collect(gen: AsyncGenerator<TurnEvent>) {
  const out: TurnEvent[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

async function acceptLatest(sessionId: number) {
  const reflections = await listReflections(db, { sessionId });
  await reviewReflection(db, reflections.at(-1)!.id, "accept");
}

beforeEach(async () => {
  db = await createDb("ephemeral");
  await migrate(db);
});

describe("refs", () => {
  it("round-trips codes", () => {
    expect(ref("hypothesis", 7)).toBe("H-007");
    expect(parseRef("h-7")).toEqual({ kind: "hypothesis", id: 7 });
    expect(parseRef("Z-1")).toBeNull();
    expect(refsIn("see [C-1] and H-012, again C-001")).toEqual(["C-001", "H-012"]);
  });
});

describe("seeding", () => {
  it("creates only documented founding questions and system self-model, once", async () => {
    await migrate(db);
    const questions = await listQuestions(db);
    expect(questions).toHaveLength(6);
    expect(questions.every((q) => q.origin === "founding")).toBe(true);
    const self = await listSelfModel(db);
    expect(self.every((s) => s.origin === "system")).toBe(true);
    const stats = await getStats(db);
    expect(stats.sessions + stats.concepts + stats.hypotheses).toBe(0);
  });
});

describe("research turn", () => {
  it("saves the exchange, then a separate reflection with provenance", async () => {
    const s = await createSession(db, {
      title: "Continuity",
      newQuestion: "Does memory make identity?",
    });
    const events = await collect(
      runTurn(db, provider, {
        sessionId: s.id,
        content: "Is psychological continuity enough for identity?",
      }),
    );
    const types = events.map((e) => e.type);
    expect(types).toEqual(
      expect.arrayContaining([
        "user.saved",
        "context",
        "delta",
        "agent.saved",
        "extraction.saved",
        "done",
      ]),
    );
    expect(types.indexOf("agent.saved")).toBeLessThan(types.indexOf("extraction.started"));

    const messages = await listMessages(db, s.id);
    expect(messages.map((m) => m.role)).toEqual(["user", "agent"]);
    expect(messages[1].content).toContain("Simulated response");

    const [reflection] = await listReflections(db, { sessionId: s.id });
    expect(reflection.kind).toBe("extraction");
    expect(reflection.message_id).toBe(messages[1].id);

    const stats = await getStats(db);
    // Everything the model extracted waits for review; nothing is accepted yet.
    expect(stats.concepts).toBe(0);
    expect(stats.pending).toBeGreaterThan(0);
    expect((await listConcepts(db, "visible")).every((c) => c.review_status === "proposed")).toBe(
      true,
    );
    const saved = events.find((e) => e.type === "extraction.saved");
    expect(saved && "created" in saved && saved.created.some((c) => c.startsWith("H-"))).toBe(true);
  });

  it("retrieves only accepted knowledge in a later session", async () => {
    const a = await createSession(db, { title: "A" });
    await collect(runTurn(db, provider, { sessionId: a.id, content: "Continuity and identity" }));
    // Founding questions are accepted; the model's proposals are not yet.
    const early = await retrieveContext(db, "what did we learn about continuity?");
    expect(early.every((c) => c.ref.startsWith("Q-"))).toBe(true);
    await acceptLatest(a.id);
    const ctx = await retrieveContext(db, "what did we learn about continuity?");
    expect(ctx.some((c) => /^[CH]-\d{3}$/.test(c.ref))).toBe(true);

    const b = await createSession(db, { title: "B" });
    const events = await collect(
      runTurn(db, provider, { sessionId: b.id, content: "Back to continuity again" }),
    );
    const context = events.find((e) => e.type === "context");
    expect(context && "items" in context && context.items.length).toBeGreaterThan(0);
    const [, agent] = await listMessages(db, b.id);
    expect(agent.context_refs.length).toBeGreaterThan(0);
  });

  it("revises a hypothesis as a new version and keeps the old one", async () => {
    const s = await createSession(db, { title: "Revision" });
    await collect(runTurn(db, provider, { sessionId: s.id, content: "Continuity matters" }));
    await acceptLatest(s.id);
    await collect(
      runTurn(db, provider, { sessionId: s.id, content: "Continuity again, revisited" }),
    );
    let all = await listAllHypotheses(db);
    const candidate = all.find((h) => h.status === "candidate")!;
    expect(candidate).toBeTruthy();
    // The proposal does not replace v1 until a researcher accepts it.
    expect(all.find((h) => h.id === candidate.supersedes_id)!.status).toBe("current");
    await reviewRecord(db, ref("hypothesis", candidate.id), "accept");
    all = await listAllHypotheses(db);
    const lineage = all.filter((h) => h.lineage_id === candidate.lineage_id);
    expect(lineage.length).toBeGreaterThanOrEqual(2);
    expect(lineage.filter((h) => h.status === "current")).toHaveLength(1);
    const v2 = lineage.find((h) => h.version === 2)!;
    expect(v2.supersedes_id).toBe(lineage.find((h) => h.version === 1)!.id);
    const events = await listEvents(db);
    expect(events.some((e) => e.type === "hypothesis.revised")).toBe(true);
  });

  it("consolidation lowers confidence through a recorded revision", async () => {
    const s = await createSession(db, { title: "Consolidate" });
    await collect(runTurn(db, provider, { sessionId: s.id, content: "Memory and continuity" }));
    await acceptLatest(s.id);
    const before = (await listAllHypotheses(db)).find((h) => h.status === "current")!;
    const applied = await consolidateSession(db, provider, s.id);
    expect(applied.reflection.kind).toBe("consolidation");
    await reviewReflection(db, applied.reflection.id, "accept");
    const current = (await listAllHypotheses(db)).find(
      (h) => h.lineage_id === before.lineage_id && h.status === "current",
    )!;
    expect(current.version).toBe(before.version + 1);
    expect(current.confidence).toBeLessThan(before.confidence);
    expect(current.stance).toBe("challenged");
    expect(current.revision_note).toBeTruthy();
  });

  it("records a failed model call instead of losing the question", async () => {
    const failing = {
      ...provider,
      async *streamText() {
        throw new Error("upstream down");
      },
    };
    const s = await createSession(db, { title: "Failure" });
    const events = await collect(runTurn(db, failing, { sessionId: s.id, content: "Hello?" }));
    expect(events.some((e) => e.type === "error")).toBe(true);
    expect((await listMessages(db, s.id)).map((m) => m.role)).toEqual(["user"]);
    expect((await listEvents(db)).some((e) => e.type === "response.failed")).toBe(true);
  });
});

describe("review", () => {
  it("rejecting a proposal keeps it out of retrieval and rejects its relations", async () => {
    const s = await createSession(db, { title: "Reject" });
    await collect(runTurn(db, provider, { sessionId: s.id, content: "Continuity and memory" }));
    const [concept] = await listConcepts(db, "visible");
    await reviewRecord(db, ref("concept", concept.id), "reject");
    await acceptLatest(s.id);
    const ctx = await retrieveContext(db, concept.name);
    expect(ctx.some((c) => c.ref === ref("concept", concept.id))).toBe(false);
    const events = await listEvents(db);
    const rejected = events.find((e) => e.type === "review.rejected")!;
    expect(rejected.actor).toBe("researcher");
  });

  it("editing an accepted hypothesis creates a researcher version", async () => {
    const s = await createSession(db, { title: "Edit" });
    const { code } = await saveArtifact(db, {
      sessionId: s.id,
      kind: "hypothesis",
      text: "Narrative continuity is necessary for identity.",
    });
    const res = await editRecord(db, code, { confidence: 0.3, note: "Counterexample: amnesia." });
    expect(res.code).not.toBe(code);
    const all = await listAllHypotheses(db);
    expect(all.find((h) => ref("hypothesis", h.id) === code)!.status).toBe("superseded");
    const v2 = all.find((h) => ref("hypothesis", h.id) === res.code)!;
    expect([v2.version, v2.source, v2.review_status]).toEqual([2, "user", "accepted"]);
  });

  it("saved artifacts are accepted, retrievable and deletable", async () => {
    const s = await createSession(db, { title: "Artifacts" });
    const { code } = await saveArtifact(db, {
      sessionId: s.id,
      kind: "observation",
      text: "Recall degrades when sessions exceed twenty turns.",
    });
    expect(code).toMatch(/^K-\d{3}$/);
    expect((await listClaims(db))[0].review_status).toBe("accepted");
    expect((await retrieveContext(db, "recall sessions turns"))[0].ref).toBe(code);
    await deleteRecord(db, code);
    expect(await listClaims(db, { scope: "all" })).toHaveLength(0);
    expect((await listEvents(db)).some((e) => e.type === "record.deleted")).toBe(true);
  });
});

describe("evaluation", () => {
  it("runs memory-v1 deterministically and keeps the first run as baseline", async () => {
    const s = await createSession(db, { title: "Eval" });
    await collect(runTurn(db, provider, { sessionId: s.id, content: "Continuity and memory" }));
    await acceptLatest(s.id);
    const first = await runEvaluation(db);
    const second = await runEvaluation(db);
    expect(second.baseline_run_id).toBe(first.id);
    expect(second.metrics).toEqual(first.metrics);
    expect(first.metrics.recall_at_5).not.toBeNull();
    expect(first.metrics.review_coverage).toBe(1);
    const obs = await getObservatory(db);
    expect(obs.latest?.id).toBe(second.id);
    expect(obs.indicators.find((i) => i.key === "integration")!.status).toBe("measured");
    expect(obs.sessions[0].accepted).toBeGreaterThan(0);
  });

  it("reports no data instead of zero on an empty lab", async () => {
    const obs = await getObservatory(db);
    expect(obs.indicators.find((i) => i.key === "recall_at_5")!.status).toBe("no_data");
    expect(obs.indicators.find((i) => i.key === "memory_use")!.display).toBe("—");
  });
});
