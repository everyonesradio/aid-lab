import { ReviewError } from "@/lib/lab/review";

/** Maps known failures to a status and message; never leaks a stack. */
export function errorResponse(err: unknown, fallback = "Something went wrong.") {
  if (err instanceof ReviewError)
    return Response.json({ error: err.message }, { status: err.status });
  console.error(err);
  return Response.json({ error: fallback }, { status: 500 });
}

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  return ((await req.json().catch(() => ({}))) ?? {}) as Partial<T>;
}
