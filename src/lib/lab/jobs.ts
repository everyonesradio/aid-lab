import "server-only";

import { currentResearcher } from "@/lib/auth/context";
import type { Db } from "@/lib/db/driver";
import type { ModelProvider } from "@/lib/models/types";

import type { Applied } from "./knowledge";
import { consolidateSession, reflectOnMessage } from "./pipeline";
import { ref } from "./refs";
import { logEvent, one, rows } from "./repo";
import type { JobKind, JobRow } from "./types";

/**
 * Reflection and consolidation run as jobs: a row in `jobs` that a runner
 * claims, works and closes. The row is the record of what happened, so a job
 * that dies with its process is still accounted for (sweepJobs). ADR 0005.
 */

/** A job never runs longer than this, whatever budget its request has left. */
export const MAX_JOB_MS = 240_000;
/** Queued this long without starting: the request that owned it is gone. */
const NEVER_STARTED_MS = 10 * 60_000;
/** Past its deadline by this much while still "running": its process is gone. */
const DEADLINE_GRACE_MS = 30_000;

const ACTIVE = `('queued', 'running')`;

export function isActive(job: Pick<JobRow, "status">): boolean {
  return job.status === "queued" || job.status === "running";
}

export class JobError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export async function enqueueJob(
  db: Db,
  input: { kind: JobKind; sessionId: number; messageId?: number | null; retryOf?: JobRow },
): Promise<{ job: JobRow; created: boolean }> {
  // One consolidation per session at a time; asking again joins the running one.
  if (input.kind === "consolidation") {
    const running = await one<JobRow>(
      db,
      `select * from jobs where kind = 'consolidation' and session_id = $1 and status in ${ACTIVE}
       order by id desc limit 1`,
      [input.sessionId],
    );
    if (running) return { job: running, created: false };
  }
  const job = (await one<JobRow>(
    db,
    `insert into jobs (kind, session_id, message_id, researcher, attempt, retry_of)
     values ($1, $2, $3, $4, $5, $6) returning *`,
    [
      input.kind,
      input.sessionId,
      input.messageId ?? null,
      currentResearcher(),
      (input.retryOf?.attempt ?? 0) + 1,
      input.retryOf?.id ?? null,
    ],
  ))!;
  return { job, created: true };
}

export function getJob(db: Db, id: number) {
  return one<JobRow>(db, `select * from jobs where id = $1`, [id]);
}

/** Latest jobs of a session, newest first. Sweeps first so stale rows read true. */
export async function listSessionJobs(db: Db, sessionId: number, limit = 20) {
  await sweepJobs(db);
  return rows<JobRow>(db, `select * from jobs where session_id = $1 order by id desc limit $2`, [
    sessionId,
    limit,
  ]);
}

/**
 * Claim and run one queued job within `budgetMs`. Never throws: the outcome is
 * written to the job row, and failures are logged as events.
 */
export async function runJob(
  db: Db,
  provider: ModelProvider,
  id: number,
  opts: { budgetMs?: number } = {},
): Promise<JobRow | null> {
  const budget = Math.max(1_000, Math.min(opts.budgetMs ?? MAX_JOB_MS, MAX_JOB_MS));
  const job = await one<JobRow>(
    db,
    `update jobs set status = 'running', started_at = now(),
       deadline_at = now() + ($2::int * interval '1 millisecond')
     where id = $1 and status = 'queued' returning *`,
    [id, budget],
  );
  if (!job) return getJob(db, id); // already claimed or finished

  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => {
      ctrl.abort(new Error("Job ran out of time."));
      resolve("timeout");
    }, budget);
  });

  try {
    const outcome = await Promise.race([work(db, provider, job, ctrl.signal), timeout]);
    if (outcome === "timeout") return finish(db, job, "timed_out", timeoutMessage(budget));
    return finish(db, job, "completed", null, {
      reflection: outcome.reflection.id,
      created: outcome.created,
      reused: outcome.reused,
    });
  } catch (err) {
    if (ctrl.signal.aborted) return finish(db, job, "timed_out", timeoutMessage(budget));
    return finish(db, job, "failed", err instanceof Error ? err.message : String(err));
  } finally {
    clearTimeout(timer);
  }
}

function work(db: Db, provider: ModelProvider, job: JobRow, signal: AbortSignal): Promise<Applied> {
  if (job.kind === "reflection") {
    if (!job.message_id) throw new Error("Reflection job has no message.");
    return reflectOnMessage(db, provider, job.message_id, signal);
  }
  if (!job.session_id) throw new Error("Consolidation job has no session.");
  return consolidateSession(db, provider, job.session_id, signal);
}

function timeoutMessage(budget: number) {
  return `Ran out of time after ${Math.round(budget / 1000)}s. Nothing was written; retry to run it again.`;
}

const LABEL: Record<JobKind, string> = { reflection: "Reflection", consolidation: "Consolidation" };

async function finish(
  db: Db,
  job: JobRow,
  status: "completed" | "failed" | "timed_out",
  error: string | null,
  result: JobRow["result"] = null,
): Promise<JobRow> {
  return db.transaction(async (tx) => {
    const done =
      (await one<JobRow>(
        tx,
        `update jobs set status = $2, error = $3, result = $4, finished_at = now()
       where id = $1 and status = 'running' returning *`,
        [job.id, status, error, result ? JSON.stringify(result) : null],
      )) ?? (await getJob(tx, job.id))!;
    if (status !== "completed") await logFailure(tx, done);
    return done;
  });
}

async function logFailure(db: Db, job: JobRow) {
  const verb = job.status === "timed_out" ? "timed out" : "failed";
  await logEvent(db, {
    type: job.status === "timed_out" ? "job.timed_out" : "job.failed",
    summary: `${LABEL[job.kind]} ${verb}: ${job.error ?? "no detail"}`,
    ref: job.message_id ? ref("message", job.message_id) : ref("session", job.session_id!),
    sessionId: job.session_id,
    data: { job: job.id, kind: job.kind, attempt: job.attempt, startedBy: job.researcher },
  });
}

/**
 * Close out jobs whose runner is gone: running past their deadline, or queued
 * so long that nothing will pick them up. Cheap; called before jobs are read.
 */
export async function sweepJobs(db: Db): Promise<JobRow[]> {
  const stale = await rows<JobRow>(
    db,
    `update jobs set
       status = case when status = 'running' then 'timed_out' else 'failed' end,
       error = case when status = 'running'
         then 'Stopped without finishing: the server ran out of time or restarted. Nothing was written; retry to run it again.'
         else 'Never started: the request that queued it ended first. Retry to run it.' end,
       finished_at = now()
     where (status = 'running' and deadline_at < now() - ($1::int * interval '1 millisecond'))
        or (status = 'queued' and created_at < now() - ($2::int * interval '1 millisecond'))
     returning *`,
    [DEADLINE_GRACE_MS, NEVER_STARTED_MS],
  );
  for (const job of stale) await logFailure(db, job);
  return stale;
}

/** Queue a failed or timed-out job again. The old row stays as history. */
export async function retryJob(db: Db, id: number): Promise<JobRow> {
  const old = await getJob(db, id);
  if (!old) throw new JobError("Unknown job.", 404);
  if (old.status !== "failed" && old.status !== "timed_out")
    throw new JobError("Only a failed or timed-out job can be retried.", 409);
  const { job } = await enqueueJob(db, {
    kind: old.kind,
    sessionId: old.session_id!,
    messageId: old.message_id,
    retryOf: old,
  });
  await logEvent(db, {
    type: "job.retried",
    actor: "researcher",
    summary: `${LABEL[old.kind]} retried (attempt ${job.attempt}).`,
    ref: old.message_id ? ref("message", old.message_id) : ref("session", old.session_id!),
    sessionId: old.session_id,
    data: { job: job.id, retryOf: old.id },
  });
  return job;
}
