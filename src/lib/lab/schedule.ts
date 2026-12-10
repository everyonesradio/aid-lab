import "server-only";

import { after } from "next/server";

import type { Db } from "@/lib/db/driver";
import type { ModelProvider } from "@/lib/models/types";

import { runJob } from "./jobs";

/** Time kept back from a route's maxDuration for closing the job row. */
const MARGIN_MS = 15_000;

/**
 * Run a job once the response has been sent, in the same function invocation
 * (Next's `after`). Best-effort by design: if the invocation dies, sweepJobs
 * marks the job and the researcher can retry. ADR 0005 covers the durable
 * alternative.
 *
 * `job` may be a promise, for routes that only know the job id once their
 * stream has finished; it resolves to null when there is nothing to run.
 */
export function runAfterResponse(
  db: Db,
  provider: ModelProvider,
  job: number | null | Promise<number | null>,
  opts: { startedAt: number; maxDurationS: number },
) {
  after(async () => {
    const id = await job;
    if (id === null) return;
    const left = opts.startedAt + opts.maxDurationS * 1000 - MARGIN_MS - Date.now();
    await runJob(db, provider, id, { budgetMs: left });
  });
}
