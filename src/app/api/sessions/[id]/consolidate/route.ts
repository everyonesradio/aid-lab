import { withResearcher } from "@/lib/auth/session";
import { consolidateSession } from "@/lib/lab/pipeline";
import { getDb } from "@/lib/lab/store";
import { getProvider } from "@/lib/models";

export const maxDuration = 300;

async function handlePOST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessionId = Number((await params).id);
  if (!Number.isInteger(sessionId))
    return Response.json({ error: "Bad session." }, { status: 400 });
  try {
    const applied = await consolidateSession(await getDb(), getProvider(), sessionId);
    return Response.json(applied);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Consolidation failed." },
      { status: 502 },
    );
  }
}

export const POST = withResearcher(handlePOST);
