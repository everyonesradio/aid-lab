import "server-only";

import { mkdir } from "node:fs/promises";
import path from "node:path";

export type PersistenceMode = "postgres" | "local" | "ephemeral";

export interface Db {
  mode: PersistenceMode;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Run a multi-statement script with no parameters. */
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

export function resolveMode(): PersistenceMode {
  if (process.env.DATABASE_URL) return "postgres";
  // Vercel's filesystem is read-only outside /tmp and wiped between instances.
  if (process.env.VERCEL || process.env.AID_EPHEMERAL === "1") return "ephemeral";
  return "local";
}

export async function createDb(mode: PersistenceMode = resolveMode()): Promise<Db> {
  if (mode === "postgres") return createPg(process.env.DATABASE_URL!);
  return createPglite(mode);
}

async function createPg(connectionString: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString, max: 5 });
  const wrap = (client: { query: typeof pool.query }): Db => ({
    mode: "postgres",
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await client.query(sql, params as unknown[]);
      return res.rows as T[];
    },
    async exec(sql: string) {
      await client.query(sql);
    },
    transaction: (fn) => fn(wrap(client)),
  });
  // Inside an explicit transaction, wrap(client) reuses that client, so nested
  // calls join it. Only the pool-level wrapper opens a new transaction.
  const db = wrap(pool);
  db.transaction = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const out = await fn(wrap(client as unknown as { query: typeof pool.query }));
      await client.query("commit");
      return out;
    } catch (err) {
      await client.query("rollback");
      throw err;
    } finally {
      client.release();
    }
  };
  return db;
}

async function createPglite(mode: "local" | "ephemeral"): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = mode === "local" ? path.join(process.cwd(), ".data", "pglite") : undefined; // in-memory
  if (dataDir) await mkdir(path.dirname(dataDir), { recursive: true });
  const pg = await PGlite.create(dataDir);
  type Q = Pick<typeof pg, "query" | "exec">;
  const wrap = (client: Q, inTx: boolean): Db => {
    const db: Db = {
      mode,
      async query<T>(sql: string, params: unknown[] = []) {
        const res = await client.query<T>(sql, params);
        return res.rows;
      },
      async exec(sql: string) {
        await client.exec(sql);
      },
      // Nested calls join the open transaction instead of deadlocking on it.
      transaction: (fn) => (inTx ? fn(db) : pg.transaction((tx) => fn(wrap(tx, true)))),
    };
    return db;
  };
  return wrap(pg, false);
}
