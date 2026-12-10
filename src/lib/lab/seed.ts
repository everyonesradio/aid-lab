/**
 * The only records AID-Lab creates on its own. Nothing here is research data:
 * the questions come from the founding essay ("Machina Sapiens", Notion) and
 * the self-model entries are written by the engineers, marked origin=system.
 */
export const FOUNDING_QUESTIONS = [
  "Is consciousness fundamentally biological, or can it emerge from different computational architectures?",
  "Is continuity a prerequisite for identity, and could artificial systems develop their own forms of continuity?",
  "If communication is universal, what forms of communication might exist beyond human language?",
  "At what point does an artificial agent become more than an instrument of its creator?",
  "If machines eventually participate in orchestrating human life, how do we preserve human agency?",
  "Are we prepared to coexist with an intelligence that doesn't necessarily experience the world as we do?",
];

export const SYSTEM_SELF_MODEL: {
  kind: "capability" | "limitation" | "assumption";
  text: string;
}[] = [
  {
    kind: "capability",
    text: "Reasons in natural language through a replaceable model provider. The memory, reflections and log belong to AID-Lab, not to the model.",
  },
  {
    kind: "capability",
    text: "Retrieves records from its own knowledge base before answering and cites them by code.",
  },
  {
    kind: "limitation",
    text: "Model weights never change here. Everything that looks like learning is software-managed memory and reflection.",
  },
  {
    kind: "limitation",
    text: "Retrieval is lexical. Records related in meaning but sharing no words can be missed.",
  },
  {
    kind: "limitation",
    text: "Extracted concepts and hypotheses are model output, not verified findings.",
  },
  {
    kind: "assumption",
    text: "Persistent memory is not evidence of consciousness or identity. Both stay open research questions.",
  },
];
