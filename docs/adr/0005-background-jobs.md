# ADR-0005: Reflection and consolidation run as jobs

**Status:** accepted · 2026-12-10 · TS-169

**Context:** A turn's reflection ran inside the request that streamed the answer, and consolidation ran inside its own request. Both share the route's 300s limit. A slow model, a long session or a dropped connection could cut them off, and nothing recorded that the work had been asked for.

**Decision:**

- **A `jobs` table is the record.** Kind, session, message, the researcher who started it, status (`queued | running | completed | failed | timed_out`), attempt, error, result, and timestamps (schema v3).
- **The answer stream ends when the answer is saved.** The turn route queues a reflection job, sends `reflection.queued`, and closes. Consolidation answers `202` with its job at once.
- **Runner: Next's `after()`.** The job runs in the same invocation once the response is sent, within what's left of the route's `maxDuration` (capped at 240s, with 15s kept back to close the row). No extra service, so it works the same locally on PGlite and on Vercel.
- **Deadlines are enforced.** An `AbortController` stops the model call. The result is checked against the abort before anything is written, and proposals are applied in one transaction. A timed-out job writes nothing.
- **Lost runners are swept.** A job still `running` 30s past its deadline becomes `timed_out`. A job `queued` for 10 minutes becomes `failed` ("never started"). Sweeps run whenever jobs are read.
- **Retry is a new row.** `POST /api/jobs/[id]` queues a new attempt (`retry_of`, `attempt + 1`) and runs it in that request's own time budget. The failed row stays as history.
- **Events:** `job.failed`, `job.timed_out` (actor `system`, with `startedBy`) and `job.retried` (actor `researcher`). Successful jobs are visible through the reflections they create and the jobs table. Logging queued, started and completed for every turn would bury the research log.
- **One consolidation per session at a time.** Asking again returns the running job.

**Rejected for now:**

- **Workflow SDK or Vercel Queues (durable, retried steps).** This is the right next step if reflection or consolidation must survive crashes, deploys, or run longer than one function's limit. It needs build-time compilation, proxy exclusions and a decision about where runs are stored. `runJob` is the seam: a workflow step would call it unchanged.
- **Inngest or Trigger.dev.** An outside service and account for work that currently fits in one invocation.

**Consequences:**

- **`after()` is best-effort.** If the instance dies mid-job, the sweep marks it and the researcher retries. Nothing is lost silently, but nothing retries on its own either.
- **A reflection shares its turn's time budget.** A very slow answer leaves less time for reflection. The retry gets a full budget.
- **A small race remains.** If the deadline passes during the final write transaction, that write can still commit while the job reads `timed_out`. The window is the length of one transaction.
