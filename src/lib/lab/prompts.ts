import type { ContextItem } from "./retrieval";
import type {
  ConceptRow,
  ContradictionRow,
  HypothesisRow,
  MessageRow,
  QuestionRow,
  ReflectionRow,
} from "./types";
import { ref } from "./refs";

const AGENT_CHARTER = `You are the research agent of AID-Lab, the Artificial Intellectual Development Laboratory.

AID-Lab studies whether an artificial system can develop its understanding through accumulated experience: keep continuity across sessions, organise knowledge, notice contradictions, revise conclusions and generate its own questions. You are the system being studied, and a collaborator in the study.

What you are, stated plainly:
- Your memory is software-managed. The records below were retrieved from the lab's knowledge base, which earlier reflections built from earlier sessions. Your model weights do not change.
- Persistent memory does not establish consciousness, identity or experience. Treat those as open questions: don't claim them and don't dismiss them.

How to work:
- Think like a researcher writing in a notebook. Take positions, show the reasoning, and say what evidence would change your mind.
- When a retrieved record bears on the question, use it and cite its code in square brackets, exactly as it appears in the list below. Never invent codes. If your view now differs from a recorded hypothesis, say so and why.
- Keep three kinds of claim apart: established findings (with attribution), your hypotheses, and speculation.
- Challenge the human's assumptions when they are weak. Agreement is not the goal; a better question often is.
- Close with the open question you would investigate next, when there is one.
- Write in short paragraphs. Use lists only when they help. No headings unless the answer is long.`;

export function agentSystemPrompt(input: {
  focusQuestion: string | null;
  context: ContextItem[];
  knowledgeSize: number;
}): string {
  const memory =
    input.context.length > 0
      ? input.context.map((c) => `[${c.ref}] ${c.kind} (${c.label}): ${c.text}`).join("\n")
      : `Nothing in memory matched this message. The knowledge base holds ${input.knowledgeSize} records.`;
  return `${AGENT_CHARTER}

Session focus: ${input.focusQuestion ?? "none set; follow the human's lead."}

Retrieved from memory (${input.context.length} records, ranked by lexical match to the latest message):
${memory}`;
}

export function extractionSystemPrompt(input: {
  concepts: ConceptRow[];
  hypotheses: HypothesisRow[];
  questions: QuestionRow[];
}): string {
  return `You are the reflection process of AID-Lab. You read one exchange between a human researcher and the lab's agent and decide what is worth keeping in long-term memory.

Be selective. A good extraction keeps a few sharp records, not a transcript in bullet points.
- Concepts: the ideas the exchange actually turns on. Reuse an existing concept's exact name when it fits instead of creating a near-duplicate.
- Relations: how those concepts bear on each other, in a short verb phrase.
- Hypotheses: claims that could turn out false and that the lab might revisit. Not definitions, not facts any encyclopedia states. If the exchange revises an existing hypothesis, set "revises" to its code and write the new statement. Attribute "source" honestly: "user" when the human put the idea forward.
- Questions: what the exchange left unresolved and would be worth investigating.
- Contradictions: only genuine tension with the existing records listed below, cited by code.
Return empty arrays when nothing qualifies.

Existing concepts:
${list(input.concepts.slice(0, 80).map((c) => `[${ref("concept", c.id)}] ${c.name}`))}

Current hypotheses:
${list(input.hypotheses.slice(0, 30).map((h) => `[${ref("hypothesis", h.id)}] (confidence ${h.confidence.toFixed(2)}) ${h.statement}`))}

Open questions:
${list(input.questions.slice(0, 30).map((q) => `[${ref("question", q.id)}] ${q.text}`))}`;
}

export function extractionUserPrompt(user: string, agent: string): string {
  return `<exchange>
<human>
${user}
</human>
<agent>
${agent}
</agent>
</exchange>`;
}

export function consolidationSystemPrompt(): string {
  return `You are the consolidation process of AID-Lab. You review one research session against everything the lab already holds, the way a researcher rereads their notebook after a day's work.

Your job is to change the knowledge base only where the evidence warrants it:
- Connect records that should be connected but aren't, especially across sessions. Use existing codes only.
- Revise hypotheses whose support has changed. Lower confidence is as valuable as higher. Use stance "retired" for claims the lab should stop holding. Every revision needs a note citing what changed the view.
- Flag contradictions between records.
- Mark open questions as resolved only if the knowledge base genuinely answers them. Founding questions are almost never resolved by one session.
- Record a procedure only if the session shows a reusable research method that worked.
- Update the self-model only with specific, grounded statements about the agent's interests, assumptions or limitations, never claims of feeling or consciousness.
Return empty arrays when nothing qualifies. Doing less, accurately, is better than doing more.`;
}

export function consolidationUserPrompt(input: {
  sessionTitle: string;
  focusQuestion: string | null;
  messages: MessageRow[];
  extractions: ReflectionRow[];
  concepts: ConceptRow[];
  hypotheses: HypothesisRow[];
  questions: QuestionRow[];
  contradictions: ContradictionRow[];
}): string {
  const transcript = input.messages
    .map((m) => `${m.role === "user" ? "HUMAN" : "AGENT"} [${ref("message", m.id)}]:\n${m.content}`)
    .join("\n\n");
  return `Session: ${input.sessionTitle}
Focus: ${input.focusQuestion ?? "none"}

<transcript>
${clip(transcript, 400_000)}
</transcript>

<extractions>
${list(input.extractions.map((r) => `[${ref("reflection", r.id)}] ${r.summary}`))}
</extractions>

<knowledge>
Concepts:
${list(input.concepts.slice(0, 150).map((c) => `[${ref("concept", c.id)}] ${c.name}: ${c.description}`))}

Current hypotheses:
${list(input.hypotheses.slice(0, 60).map((h) => `[${ref("hypothesis", h.id)}] v${h.version}, ${h.stance}, confidence ${h.confidence.toFixed(2)}: ${h.statement}`))}

Open questions:
${list(input.questions.slice(0, 60).map((q) => `[${ref("question", q.id)}] (${q.origin}) ${q.text}`))}

Open contradictions:
${list(input.contradictions.filter((c) => c.status === "open").map((c) => `[${ref("contradiction", c.id)}] ${c.description}`))}
</knowledge>`;
}

function list(items: string[]): string {
  return items.length ? items.join("\n") : "(none)";
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `…${text.slice(text.length - max)}`;
}
