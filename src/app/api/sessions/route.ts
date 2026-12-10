import { withResearcher } from "@/lib/auth/session";
import { createSession, one } from "@/lib/lab/repo";
import { getDb } from "@/lib/lab/store";

async function handlePOST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    title?: string;
    focusQuestionId?: number;
    question?: string;
  };
  const question = body.question?.trim().slice(0, 600) || null;
  const db = await getDb();

  let focusText: string | null = question;
  if (body.focusQuestionId) {
    const q = await one<{ text: string }>(db, `select text from questions where id = $1`, [
      body.focusQuestionId,
    ]);
    if (!q) return Response.json({ error: "Unknown question." }, { status: 400 });
    focusText = q.text;
  }
  const title = (body.title?.trim() || focusText || "Open investigation").slice(0, 140);
  const session = await createSession(db, {
    title,
    focusQuestionId: body.focusQuestionId ?? null,
    newQuestion: body.focusQuestionId ? null : question,
  });
  return Response.json({ session }, { status: 201 });
}

export const POST = withResearcher(handlePOST);
