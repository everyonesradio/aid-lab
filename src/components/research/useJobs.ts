"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import type { JobRow } from "@/lib/lab/types";

const POLL_MS = 1500;

export const isActiveJob = (j: Pick<JobRow, "status">) =>
  j.status === "queued" || j.status === "running";

/**
 * Follows a session's background jobs: polls the active ones and refreshes the
 * page when one finishes, so its proposals (or its failure) show up.
 */
export function useJobs(initial: JobRow[]) {
  const router = useRouter();
  const [tracked, setTracked] = useState<Record<number, JobRow>>({});

  // Server data wins for anything it knows; local entries cover jobs queued
  // since the last render.
  const jobs: Record<number, JobRow> = { ...tracked };
  for (const j of initial) if (!tracked[j.id] || !isActiveJob(j)) jobs[j.id] = j;

  const track = useCallback((job: JobRow) => setTracked((t) => ({ ...t, [job.id]: job })), []);

  const activeIds = Object.values(jobs)
    .filter(isActiveJob)
    .map((j) => j.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (!activeIds) return;
    let stop = false;
    const timer = setTimeout(async () => {
      const ids = activeIds.split(",").map(Number);
      let finished = false;
      for (const id of ids) {
        const res = await fetch(`/api/jobs/${id}`, { cache: "no-store" }).catch(() => null);
        const data = res?.ok ? ((await res.json()) as { job: JobRow }) : null;
        if (stop || !data) continue;
        if (!isActiveJob(data.job)) finished = true;
        setTracked((t) => ({ ...t, [id]: data.job }));
      }
      if (finished && !stop) router.refresh();
    }, POLL_MS);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [activeIds, router]);

  const retry = useCallback(
    async (id: number): Promise<string | null> => {
      const res = await fetch(`/api/jobs/${id}`, { method: "POST" }).catch(() => null);
      const data = (await res?.json().catch(() => ({}))) as { job?: JobRow; error?: string };
      if (!res?.ok || !data.job) return data.error ?? "Retry failed. Nothing was changed.";
      track(data.job);
      router.refresh();
      return null;
    },
    [router, track],
  );

  return { jobs: Object.values(jobs).sort((a, b) => b.id - a.id), track, retry };
}

/** Failed or timed-out jobs that a later attempt hasn't replaced. */
export function unresolved(jobs: JobRow[]): JobRow[] {
  const retried = new Set(jobs.map((j) => j.retry_of).filter((v) => v !== null));
  return jobs.filter(
    (j) => (j.status === "failed" || j.status === "timed_out") && !retried.has(j.id),
  );
}
