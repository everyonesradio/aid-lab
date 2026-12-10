import { withResearcher } from "@/lib/auth/session";
import { enqueueJob } from "@/lib/lab/jobs";
import { getSession } from "@/lib/lab/repo";
import { runAfterResponse } from "@/lib/lab/schedule";
import { getDb } from "@/lib/lab/store";
import { getProvider } from "@/lib/models";

export const maxDuration = 300;

/** Queue a consolidation and answer at once; follow it at /api/jobs/[id]. */
async function handlePOST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  const sessionId = Number((await params).id);
  if (!Number.isInteger(sessionId))
    return Response.json({ error: "Bad session." }, { status: 400 });
  const db = await getDb();
  if (!(await getSession(db, sessionId)))
    return Response.json({ error: "Unknown session." }, { status: 404 });

  const { job, created } = await enqueueJob(db, { kind: "consolidation", sessionId });
  if (created)
    runAfterResponse(db, getProvider(), job.id, { startedAt, maxDurationS: maxDuration });
  return Response.json({ job }, { status: 202 });
}

export const POST = withResearcher(handlePOST);
