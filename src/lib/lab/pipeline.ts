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
 * One research turn: record the question, retrieve memory, answer, then
 * reflect on the exchange as a separate step. Yields each stage so the UI can
 * show the answer and the reflection as distinct records.
 *
 * Failure is recorded, not hidden: the user's message is saved even if the
 * model call fails, and a failed reflection is logged as such.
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

  yield { type: "extraction.started" };
  try {
    const applied = await extract(db, provider, {
      sessionId: session.id,
      messageId: agentMsg.id,
      user: content,
      agent: answer,
      signal: input.signal,
    });
    yield { type: "extraction.saved", ...applied };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await logEvent(db, {
      type: "reflection.failed",
      summary: `Extraction failed: ${error}`,
      ref: ref("message", agentMsg.id),
      sessionId: session.id,
    });
    yield { type: "extraction.failed", error };
  }
  yield { type: "done" };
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
  return applyExtraction(db, {
    output: result.object,
    sessionId: input.sessionId,
    messageId: input.messageId,
    provider: provider.info.provider,
    model: result.model,
  });
}

/** Review a whole session against the knowledge base. User-triggered. */
export async function consolidateSession(
  db: Db,
  provider: ModelProvider,
  sessionId: number,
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
  try {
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
    });
    const applied = await applyConsolidation(db, {
      output: result.object,
      sessionId,
      provider: provider.info.provider,
      model: result.model,
    });
    await touchSession(db, sessionId);
    return applied;
  } catch (err) {
    await logEvent(db, {
      type: "reflection.failed",
      summary: `Consolidation failed: ${err instanceof Error ? err.message : String(err)}`,
      ref: ref("session", sessionId),
      sessionId,
    });
    throw err;
  }
}
