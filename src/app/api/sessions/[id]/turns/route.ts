import { withResearcher } from "@/lib/auth/session";
import type { TurnEvent } from "@/lib/lab/events";
import { enqueueJob } from "@/lib/lab/jobs";
import { runTurn } from "@/lib/lab/pipeline";
import { runAfterResponse } from "@/lib/lab/schedule";
import { getDb } from "@/lib/lab/store";
import { getProvider } from "@/lib/models";

export const maxDuration = 300;

const MAX_CHARS = 20_000;

async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  const sessionId = Number((await params).id);
  const { content } = (await req.json().catch(() => ({}))) as { content?: string };
  if (!Number.isInteger(sessionId))
    return Response.json({ error: "Bad session." }, { status: 400 });
  if (!content?.trim()) return Response.json({ error: "Write a question first." }, { status: 400 });
  if (content.length > MAX_CHARS) {
    return Response.json({ error: `Keep it under ${MAX_CHARS} characters.` }, { status: 413 });
  }

  const db = await getDb();
  const provider = getProvider();
  const encoder = new TextEncoder();

  // Reflection runs after the answer has been sent, once its job exists.
  let queue: (id: number | null) => void = () => {};
  runAfterResponse(db, provider, new Promise<number | null>((r) => (queue = r)), {
    startedAt,
    maxDurationS: maxDuration,
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // The client may disconnect (or press stop); the turn still finishes
      // writing its records, it just stops sending them.
      let open = true;
      const send = (e: TurnEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          open = false;
        }
      };
      let answered: number | null = null;
      try {
        for await (const event of runTurn(db, provider, {
          sessionId,
          content,
          signal: req.signal,
        })) {
          if (event.type === "agent.saved" && event.message.stop_reason !== "stopped")
            answered = event.message.id;
          if (event.type === "done" && answered !== null) {
            const { job } = await enqueueJob(db, {
              kind: "reflection",
              sessionId,
              messageId: answered,
            });
            queue(job.id);
            send({ type: "reflection.queued", job });
          }
          send(event);
        }
      } catch (err) {
        send({
          type: "error",
          stage: "response",
          error: err instanceof Error ? err.message : "Failed",
        });
      } finally {
        queue(null); // no-op once a job was queued
        if (open) {
          try {
            controller.close();
          } catch {
            // already closed by the client
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}

export const POST = withResearcher(handlePOST);
