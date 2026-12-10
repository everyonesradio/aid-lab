import "server-only";

import { resolveMode, type PersistenceMode } from "@/lib/db/driver";
import { getProvider, type ModelInfo } from "@/lib/models";

import { getStats } from "./repo";
import { getDb } from "./store";
import type { LabStats } from "./types";

export interface LabStatus {
  model: ModelInfo;
  persistence: PersistenceMode;
  stats: LabStats;
}

export async function getLabStatus(): Promise<LabStatus> {
  const db = await getDb();
  return { model: getProvider().info, persistence: resolveMode(), stats: await getStats(db) };
}
