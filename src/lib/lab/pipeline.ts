import "server-only";

import type { Db } from "@/lib/db/driver";
import type { ModelProvider } from "@/lib/models/types";

import type { TurnEvent } from "./events";
import { applyConsolidation, applyExtraction, type Applied } from "./knowledge";
import {
  agentSystemPrompt,
  consolidationSystemPrompt,
  consolidationUserPrompt,
  extractionSystemPrompt,
  extractionUserPrompt,
} from "./prompts";
import { ref } from "./refs";
import {
  getSession,
  getStats,
  listConcepts,
  listContradictions,
  listCurrentHypotheses,
  listMessages,
  listQuestions,
  listReflections,
  logEvent,
  one,
  touchSession,
} from "./repo";
import { retrieveContext } from "./retrieval";
import { ConsolidationSchema, ExtractionSchema } from "./schemas";
import type { MessageRow } from "./types";

const HISTORY_TURNS = 24;

/**
 * One research turn: record the question, retrieve memory, answer. Yields each
 * stage so the UI can stream it. Reflection is a separate job the caller
 * queues once the answer is saved (reflectOnMessage).
 *
 * Failure is recorded, not hidden: the user's message is saved even if the
 * model call fails.
 */
export async function* runTurn(
  db: Db,
  provider: ModelProvider,
  input: { sessionId: number; content: string; signal?: AbortSignal },
): AsyncGenerator<TurnEvent> {
  const session = await getSession(db, input.sessionId);
  if (!session) throw new Error(`Session ${input.sessionId} not found`);
  const content = input.content.trim();

  const history = await listMessages(db, session.id);
  const userMsg = (await one<MessageRow>(
    db,
    `insert into messages (session_id, role, content) values ($1, 'user', $2) returning *`,
    [session.id, content],
  ))!;
  await touchSession(db, session.id);
  yield { type: "user.saved", message: userMsg };

  const context = await retrieveContext(db, content);
  yield { type: "context", items: context };

  const stats = await getStats(db);
  const system = agentSystemPrompt({
    focusQuestion: session.focus_question,
    context,
    knowledgeSize: stats.concepts + stats.hypotheses + stats.openQuestions + stats.procedures,
  });
  const messages = [...history.slice(-HISTORY_TURNS), userMsg].map((m) => ({
    role: m.role === "user" ? ("user" as const) : ("assistant" as const),
    content: m.content,
  }));

  let answer = "";
  let stopReason: string | null = null;
  let servedBy = provider.info.model;
  let usage: unknown = null;
  try {
    for await (const ev of provider.streamText({ system, messages, signal: input.signal })) {
      if (ev.type === "text") {
        answer += ev.text;
        yield { type: "delta", text: ev.text };
      } else {
        stopReason = ev.stopReason;
        servedBy = ev.servedBy ?? servedBy;
        usage = ev.usage ?? null;
      }
    }
  } catch (err) {
    if (input.signal?.aborted) {
      // Stopped by the researcher. Keep what was written, marked as partial,
      // and don't reflect on a half answer.
      const partial = answer.trim()
        ? (await one<MessageRow>(
            db,
            `insert into messages (session_id, role, content, provider, model, context_refs, stop_reason)
             values ($1, 'agent', $2, $3, $4, $5, 'stopped') returning *`,
            [
              session.id,
              answer,
              provider.info.provider,
              servedBy,
              JSON.stringify(context.map((c) => c.ref)),
            ],
          ))!
        : null;
      await logEvent(db, {
        type: "response.stopped",
        actor: "researcher",
        summary: partial
          ? "Response stopped by the researcher; partial answer kept."
          : "Response stopped before any text.",
        ref: ref("message", partial?.id ?? userMsg.id),
        sessionId: session.id,
      });
      if (partial) yield { type: "agent.saved", message: partial };
      yield { type: "done" };
      return;
    }
    const error = err instanceof Error ? err.message : String(err);
    await logEvent(db, {
      type: "response.failed",
      summary: error,
      ref: ref("message", userMsg.id),
      sessionId: session.id,
    });
    yield { type: "error", stage: "response", error };
    yield { type: "done" };
    return;
  }

  const agentMsg = (await one<MessageRow>(
    db,
    `insert into messages (session_id, role, content, provider, model, context_refs, stop_reason, usage)
     values ($1, 'agent', $2, $3, $4, $5, $6, $7) returning *`,
    [
      session.id,
      answer,
      provider.info.provider,
      servedBy,
      JSON.stringify(context.map((c) => c.ref)),
      stopReason,
      usage ? JSON.stringify(usage) : null,
    ],
  ))!;
  await touchSession(db, session.id);
  await logEvent(db, {
    type: "response.saved",
    actor: "agent",
    summary: `${context.length} record${context.length === 1 ? "" : "s"} retrieved · ${answer.length} chars · stop: ${stopReason ?? "n/a"}`,
    ref: ref("message", agentMsg.id),
    sessionId: session.id,
    data: { context: context.map((c) => c.ref), model: servedBy },
  });
  yield { type: "agent.saved", message: agentMsg };
  yield { type: "done" };
}

/**
 * Reflect on one answered exchange: a separate structured call whose output is
 * stored verbatim and applied as proposals. Runs as a job (src/lib/lab/jobs.ts),
 * after the answer has been sent.
 */
export async function reflectOnMessage(
  db: Db,
  provider: ModelProvider,
  messageId: number,
  signal?: AbortSignal,
): Promise<Applied> {
  const agent = await one<MessageRow>(
    db,
    `select * from messages where id = $1 and role = 'agent'`,
    [messageId],
  );
  if (!agent) throw new Error(`No agent message ${messageId} to reflect on.`);
  const question = await one<MessageRow>(
    db,
    `select * from messages where session_id = $1 and role = 'user' and id < $2 order by id desc limit 1`,
    [agent.session_id, agent.id],
  );
  return extract(db, provider, {
    sessionId: agent.session_id,
    messageId: agent.id,
    user: question?.content ?? "",
    agent: agent.content,
    signal,
  });
}

async function extract(
  db: Db,
  provider: ModelProvider,
  input: {
    sessionId: number;
    messageId: number;
    user: string;
    agent: string;
    signal?: AbortSignal;
  },
): Promise<Applied> {
  const [concepts, hypotheses, questions] = await Promise.all([
    // Visible concepts and questions so the model reuses names instead of
    // re-proposing them; only accepted hypotheses can be revised.
    listConcepts(db, "visible"),
    listCurrentHypotheses(db, "accepted"),
    listQuestions(db, "open", "visible"),
  ]);
  const result = await provider.generateObject({
    name: "extraction",
    schema: ExtractionSchema,
    system: extractionSystemPrompt({ concepts, hypotheses, questions }),
    messages: [{ role: "user", content: extractionUserPrompt(input.user, input.agent) }],
    signal: input.signal,
  });
  // A job that ran out of time must not write proposals late.
  input.signal?.throwIfAborted();
  return applyExtraction(db, {
    output: result.object,
    sessionId: input.sessionId,
    messageId: input.messageId,
    provider: provider.info.provider,
    model: result.model,
  });
}

/** Review a whole session against the knowledge base. User-triggered; runs as a job. */
export async function consolidateSession(
  db: Db,
  provider: ModelProvider,
  sessionId: number,
  signal?: AbortSignal,
): Promise<Applied> {
  const session = await getSession(db, sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);
  const [messages, reflections, concepts, hypotheses, questions, contradictions] =
    await Promise.all([
      listMessages(db, sessionId),
      listReflections(db, { sessionId }),
      listConcepts(db, "accepted"),
      listCurrentHypotheses(db, "accepted"),
      listQuestions(db, "open", "accepted"),
      listContradictions(db, "accepted"),
    ]);
  if (messages.length === 0) throw new Error("Nothing to consolidate: the session is empty.");
  const result = await provider.generateObject({
    name: "consolidation",
    schema: ConsolidationSchema,
    system: consolidationSystemPrompt(),
    messages: [
      {
        role: "user",
        content: consolidationUserPrompt({
          sessionTitle: session.title,
          focusQuestion: session.focus_question,
          messages,
          extractions: reflections.filter((r) => r.kind === "extraction"),
          concepts,
          hypotheses,
          questions,
          contradictions,
        }),
      },
    ],
    signal,
  });
  signal?.throwIfAborted();
  const applied = await applyConsolidation(db, {
    output: result.object,
    sessionId,
    provider: provider.info.provider,
    model: result.model,
  });
  await touchSession(db, sessionId);
  return applied;
}
