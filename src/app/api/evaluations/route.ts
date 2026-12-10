import { withResearcher } from "@/lib/auth/session";
import { errorResponse } from "@/lib/http/errors";
import { runEvaluation } from "@/lib/lab/evaluation";
import { getDb } from "@/lib/lab/store";

/** Runs the deterministic memory-v1 suite. No model call, no cost. */
async function handlePOST() {
  try {
    return Response.json({ run: await runEvaluation(await getDb()) }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Evaluation failed.");
  }
}

export const POST = withResearcher(handlePOST);
