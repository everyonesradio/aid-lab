import { beforeEach, describe, expect, it } from "vitest";

import { createDb, type Db } from "@/lib/db/driver";
import { createMockProvider } from "@/lib/models/mock";
import type { ModelProvider } from "@/lib/models/types";

import { enqueueJob, getJob, retryJob, runJob, sweepJobs } from "./jobs";
import { mockFixtures } from "./mock-fixtures";
import { runTurn } from "./pipeline";
import { createSession, getStats, listEvents, listMessages, listReflections, rows } from "./repo";
import { migrate } from "./store";

const provider = createMockProvider(mockFixtures);
let db: Db;

beforeEach(async () => {
  db = await createDb("ephemeral");
  await migrate(db);
});

async function answered(content = "Continuity and memory") {
  const s = await createSession(db, { title: "Jobs" });
  for await (const e of runTurn(db, provider, { sessionId: s.id, content })) void e;
  const [, agent] = await listMessages(db, s.id);
  return { session: s, agent };
}

/** A provider whose structured calls never answer, but honour abort. */
const hanging: ModelProvider = {
  ...provider,
  generateObject: (req) =>
    new Promise((_, reject) =>
      req.signal?.addEventListener("abort", () => reject(req.signal!.reason)),
    ),
};

/** A provider whose structured calls ignore abort and answer late. */
const late: ModelProvider = {
  ...provider,
  generateObject: async (req) => {
    await new Promise((r) => setTimeout(r, 1_500));
    return provider.generateObject(req);
  },
};

describe("jobs", () => {
  it("runs a reflection to completion and records what it proposed", async () => {
    const { session, agent } = await answered();
    const { job } = await enqueueJob(db, {
      kind: "reflection",
      sessionId: session.id,
      messageId: agent.id,
    });
    expect(job.status).toBe("queued");
    const done = await runJob(db, provider, job.id);
    expect(done?.status).toBe("completed");
    expect(done?.result?.created.length).toBeGreaterThan(0);
    expect(done?.started_at && done.finished_at).toBeTruthy();
    // A second runner can't claim it again.
    expect((await runJob(db, provider, job.id))?.status).toBe("completed");
    expect(await listReflections(db, { sessionId: session.id })).toHaveLength(1);
  });

  it("marks a failure, logs it, and leaves the session and memory alone", async () => {
    const { session, agent } = await answered();
    const before = await getStats(db);
    const failing: ModelProvider = {
      ...provider,
      generateObject: async () => {
        throw new Error("upstream down");
      },
    };
    const { job } = await enqueueJob(db, {
      kind: "reflection",
      sessionId: session.id,
      messageId: agent.id,
    });
    const done = await runJob(db, failing, job.id);
    expect(done?.status).toBe("failed");
    expect(done?.error).toContain("upstream down");
    expect(await getStats(db)).toEqual(before);
    expect((await listMessages(db, session.id)).map((m) => m.role)).toEqual(["user", "agent"]);
    const failed = (await listEvents(db)).find((e) => e.type === "job.failed");
    expect(failed?.actor).toBe("system");
    expect(failed?.session_id).toBe(session.id);
  });

  it("times out a slow job without writing anything", async () => {
    const { session, agent } = await answered();
    const before = await getStats(db);
    const { job } = await enqueueJob(db, {
      kind: "reflection",
      sessionId: session.id,
      messageId: agent.id,
    });
    const done = await runJob(db, hanging, job.id, { budgetMs: 1_000 });
    expect(done?.status).toBe("timed_out");
    expect(await getStats(db)).toEqual(before);
    expect((await listEvents(db)).some((e) => e.type === "job.timed_out")).toBe(true);
  });

  it("drops a result that arrives after the deadline", async () => {
    const { session, agent } = await answered();
    const { job } = await enqueueJob(db, {
      kind: "reflection",
      sessionId: session.id,
      messageId: agent.id,
    });
    expect((await runJob(db, late, job.id, { budgetMs: 1_000 }))?.status).toBe("timed_out");
    await new Promise((r) => setTimeout(r, 1_000)); // the late answer lands now
    expect(await listReflections(db, { sessionId: session.id })).toHaveLength(0);
    expect((await getJob(db, job.id))?.status).toBe("timed_out");
  });

  it("sweeps jobs whose runner is gone, and retries them as a new attempt", async () => {
    const { session, agent } = await answered();
    const { job: stuck } = await enqueueJob(db, {
      kind: "reflection",
      sessionId: session.id,
      messageId: agent.id,
    });
    const { job: lost } = await enqueueJob(db, { kind: "consolidation", sessionId: session.id });
    await rows(
      db,
      `update jobs set status = 'running', started_at = now() - interval '10 minutes',
         deadline_at = now() - interval '5 minutes' where id = $1`,
      [stuck.id],
    );
    await rows(db, `update jobs set created_at = now() - interval '1 hour' where id = $1`, [
      lost.id,
    ]);
    const swept = await sweepJobs(db);
    expect(swept.map((j) => [j.id, j.status])).toEqual(
      expect.arrayContaining([
        [stuck.id, "timed_out"],
        [lost.id, "failed"],
      ]),
    );

    const again = await retryJob(db, stuck.id);
    expect(again).toMatchObject({ status: "queued", attempt: 2, retry_of: stuck.id });
    expect((await runJob(db, provider, again.id))?.status).toBe("completed");
    await expect(retryJob(db, again.id)).rejects.toThrow(/failed or timed-out/);
  });

  it("keeps one consolidation per session running at a time", async () => {
    const { session } = await answered();
    const a = await enqueueJob(db, { kind: "consolidation", sessionId: session.id });
    const b = await enqueueJob(db, { kind: "consolidation", sessionId: session.id });
    expect(b).toEqual({ job: a.job, created: false });
    expect((await runJob(db, provider, a.job.id))?.status).toBe("completed");
    const c = await enqueueJob(db, { kind: "consolidation", sessionId: session.id });
    expect(c.created).toBe(true);
  });
});
