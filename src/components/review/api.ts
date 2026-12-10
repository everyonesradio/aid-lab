/** Small client helpers for the review endpoints. Errors come back as text. */
async function call(
  url: string,
  init: RequestInit,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: { "content-type": "application/json", ...init.headers },
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? `Request failed (${res.status}).` };
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Network error. Nothing was changed." };
  }
}

export const reviewRecord = (code: string, action: "accept" | "reject" | "defer") =>
  call(`/api/records/${code}`, { method: "POST", body: JSON.stringify({ action }) });

export const editRecord = (code: string, patch: Record<string, unknown>) =>
  call(`/api/records/${code}`, { method: "PATCH", body: JSON.stringify(patch) });

export const deleteRecord = (code: string) => call(`/api/records/${code}`, { method: "DELETE" });

export const reviewReflection = (id: number, action: "accept" | "reject") =>
  call(`/api/reflections/${id}/review`, { method: "POST", body: JSON.stringify({ action }) });

export const saveArtifact = (sessionId: number, body: Record<string, unknown>) =>
  call(`/api/sessions/${sessionId}/artifacts`, { method: "POST", body: JSON.stringify(body) });
