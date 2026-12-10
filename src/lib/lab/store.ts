import "server-only";

import { createDb, type Db } from "@/lib/db/driver";
import { SCHEMA, SCHEMA_VERSION } from "@/lib/db/schema";

import { FOUNDING_QUESTIONS, SYSTEM_SELF_MODEL } from "./seed";

const g = globalThis as unknown as { __aidDb?: Promise<Db> };

/** One database per process. Survives dev hot reloads. */
export function getDb(): Promise<Db> {
  g.__aidDb ??= createDb().then(async (db) => {
    await migrate(db);
    return db;
  });
  g.__aidDb.catch(() => (g.__aidDb = undefined));
  return g.__aidDb;
}

export async function migrate(db: Db): Promise<void> {
  await db.exec(SCHEMA);
  await db.transaction(async (tx) => {
    const seeded = await tx.query<{ value: unknown }>(
      `select value from meta where key = 'seeded'`,
    );
    if (seeded.length === 0) {
      for (const text of FOUNDING_QUESTIONS) {
        await tx.query(
          `insert into questions (text, origin, review_status) values ($1, 'founding', 'accepted')`,
          [text],
        );
      }
      for (const entry of SYSTEM_SELF_MODEL) {
        await tx.query(
          `insert into self_model (kind, text, origin, review_status) values ($1, $2, 'system', 'accepted')`,
          [entry.kind, entry.text],
        );
      }
      await tx.query(
        `insert into events (type, summary) values ('lab.initialized', 'Laboratory initialized with 6 founding questions and the system self-model.')`,
      );
      await tx.query(`insert into meta (key, value) values ('seeded', 'true')`);
    }
    await tx.query(
      `insert into meta (key, value) values ('schema_version', $1)
       on conflict (key) do update set value = excluded.value`,
      [JSON.stringify(SCHEMA_VERSION)],
    );
  });
}
