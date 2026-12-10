import { withResearcher } from "@/lib/auth/session";
import { readJson } from "@/lib/http/errors";
import { renameSession } from "@/lib/lab/repo";
import { getDb } from "@/lib/lab/store";

async function handlePATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const title = (await readJson<{ title: string }>(req)).title?.trim().slice(0, 140);
  if (!Number.isInteger(id) || !title) {
    return Response.json({ error: "Expected a title." }, { status: 400 });
  }
  const session = await renameSession(await getDb(), id, title);
  return session
    ? Response.json({ session })
    : Response.json({ error: "Session not found." }, { status: 404 });
}

export const PATCH = withResearcher(handlePATCH);
