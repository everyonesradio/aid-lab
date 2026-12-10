import { withResearcher } from "@/lib/auth/session";
import { errorResponse, readJson } from "@/lib/http/errors";
import {
  deleteRecord,
  editRecord,
  reviewRecord,
  type RecordPatch,
  type ReviewAction,
} from "@/lib/lab/review";
import { getDb } from "@/lib/lab/store";

type Ctx = { params: Promise<{ ref: string }> };

const ACTIONS: ReviewAction[] = ["accept", "reject", "defer"];

/** Review a proposal: { action: "accept" | "reject" | "defer", note? }. */
async function handlePOST(req: Request, { params }: Ctx) {
  const { ref } = await params;
  const body = await readJson<{ action: ReviewAction; note: string }>(req);
  if (!body.action || !ACTIONS.includes(body.action)) {
    return Response.json({ error: "action must be accept, reject or defer." }, { status: 400 });
  }
  try {
    return Response.json(await reviewRecord(await getDb(), ref, body.action, { note: body.note }));
  } catch (err) {
    return errorResponse(err, "Review failed.");
  }
}

/** Edit a record. Editing a proposal accepts it; an accepted hypothesis gets a new version. */
async function handlePATCH(req: Request, { params }: Ctx) {
  const { ref } = await params;
  const body = await readJson<RecordPatch>(req);
  const patch: RecordPatch = {};
  for (const key of ["name", "description", "statement", "text", "title", "note"] as const) {
    if (typeof body[key] === "string") patch[key] = body[key]!.slice(0, 4000);
  }
  if (typeof body.confidence === "number") patch.confidence = body.confidence;
  if (body.stance && ["proposed", "supported", "challenged", "retired"].includes(body.stance)) {
    patch.stance = body.stance;
  }
  try {
    return Response.json(await editRecord(await getDb(), ref, patch));
  } catch (err) {
    return errorResponse(err, "Edit failed.");
  }
}

async function handleDELETE(_req: Request, { params }: Ctx) {
  const { ref } = await params;
  try {
    return Response.json(await deleteRecord(await getDb(), ref));
  } catch (err) {
    return errorResponse(err, "Delete failed.");
  }
}

export const POST = withResearcher(handlePOST);
export const PATCH = withResearcher(handlePATCH);
export const DELETE = withResearcher(handleDELETE);
