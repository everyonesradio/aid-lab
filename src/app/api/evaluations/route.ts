import { errorResponse } from "@/lib/http/errors";
import { runEvaluation } from "@/lib/lab/evaluation";
import { getDb } from "@/lib/lab/store";

/** Runs the deterministic memory-v1 suite. No model call, no cost. */
export async function POST() {
  try {
    return Response.json({ run: await runEvaluation(await getDb()) }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Evaluation failed.");
  }
}
