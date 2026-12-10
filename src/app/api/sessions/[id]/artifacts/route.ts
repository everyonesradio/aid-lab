import { withResearcher } from "@/lib/auth/session";
import { errorResponse, readJson } from "@/lib/http/errors";
import { saveArtifact, type ArtifactKind } from "@/lib/lab/review";
import { getDb } from "@/lib/lab/store";

const KINDS: ArtifactKind[] = [
  "observation",
  "claim",
  "conclusion",
  "question",
  "hypothesis",
  "concept",
];

async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessionId = Number((await params).id);
  const body = await readJson<{
    kind: ArtifactKind;
    text: string;
    name: string;
    confidence: number;
    messageId: number;
    origin: "user" | "agent";
  }>(req);
  if (
    !Number.isInteger(sessionId) ||
    !body.kind ||
    !KINDS.includes(body.kind) ||
    !body.text?.trim()
  ) {
    return Response.json({ error: "Expected a kind and some text." }, { status: 400 });
  }
  try {
    const result = await saveArtifact(await getDb(), {
      sessionId,
      kind: body.kind,
      text: body.text.slice(0, 4000),
      name: body.name?.slice(0, 120),
      confidence: typeof body.confidence === "number" ? body.confidence : undefined,
      messageId: Number.isInteger(body.messageId) ? body.messageId : null,
      origin: body.origin === "agent" ? "agent" : "user",
    });
    return Response.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Could not save.");
  }
}

export const POST = withResearcher(handlePOST);
