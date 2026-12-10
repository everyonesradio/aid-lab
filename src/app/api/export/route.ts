import { withResearcher } from "@/lib/auth/session";
import { rows } from "@/lib/lab/repo";
import { getDb } from "@/lib/lab/store";

const TABLES = [
  "questions",
  "sessions",
  "messages",
  "reflections",
  "concepts",
  "relations",
  "hypotheses",
  "contradictions",
  "procedures",
  "self_model",
  "claims",
  "evaluation_runs",
  "events",
];

/** The whole intellectual history as one JSON document. */
async function handleGET() {
  const db = await getDb();
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = await rows(db, `select * from ${t} order by id`);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), ...data }, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="aid-lab-${stamp}.json"`,
    },
  });
}

export const GET = withResearcher(handleGET);
