import { withResearcher } from "@/lib/auth/session";
import { getJob, JobError, retryJob, sweepJobs } from "@/lib/lab/jobs";
import { runAfterResponse } from "@/lib/lab/schedule";
import { getDb } from "@/lib/lab/store";
import { getProvider } from "@/lib/models";

export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

/** A job's status, for the client to follow until it finishes. */
async function handleGET(_req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "Bad job." }, { status: 400 });
  const db = await getDb();
  await sweepJobs(db);
  const job = await getJob(db, id);
  if (!job) return Response.json({ error: "Unknown job." }, { status: 404 });
  return Response.json({ job }, { headers: { "cache-control": "no-store" } });
}

/** Retry a failed or timed-out job. It runs in this request's time budget. */
async function handlePOST(_req: Request, { params }: Ctx) {
  const startedAt = Date.now();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "Bad job." }, { status: 400 });
  const db = await getDb();
  try {
    const job = await retryJob(db, id);
    runAfterResponse(db, getProvider(), job.id, { startedAt, maxDurationS: maxDuration });
    return Response.json({ job }, { status: 202 });
  } catch (err) {
    if (err instanceof JobError)
      return Response.json({ error: err.message }, { status: err.status });
    throw err;
  }
}

export const GET = withResearcher(handleGET);
export const POST = withResearcher(handlePOST);
