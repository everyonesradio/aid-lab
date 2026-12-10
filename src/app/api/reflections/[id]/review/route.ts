import { withResearcher } from "@/lib/auth/session";
import { errorResponse, readJson } from "@/lib/http/errors";
import { reviewReflection, type ReviewAction } from "@/lib/lab/review";
import { getDb } from "@/lib/lab/store";

/** Accept or reject everything one reflection proposed that is still undecided. */
async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const body = await readJson<{ action: ReviewAction }>(req);
  if (!Number.isInteger(id) || (body.action !== "accept" && body.action !== "reject")) {
    return Response.json(
      { error: "Expected a reflection id and accept or reject." },
      { status: 400 },
    );
  }
  try {
    return Response.json({ results: await reviewReflection(await getDb(), id, body.action) });
  } catch (err) {
    return errorResponse(err, "Review failed.");
  }
}

export const POST = withResearcher(handlePOST);
