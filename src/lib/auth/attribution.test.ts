import { describe, expect, it } from "vitest";

import { createDb } from "@/lib/db/driver";
import { logEvent, rows } from "@/lib/lab/repo";
import { migrate } from "@/lib/lab/store";

import { runAsResearcher } from "./context";

describe("researcher attribution", () => {
  it("records who acted on researcher events only", async () => {
    const db = await createDb("ephemeral");
    await migrate(db);
    await migrate(db); // the v2 column is added idempotently

    await runAsResearcher("ada@lab.org", async () => {
      await logEvent(db, { type: "test.researcher", actor: "researcher", summary: "r" });
      await logEvent(db, { type: "test.agent", actor: "agent", summary: "a" });
    });
    await logEvent(db, { type: "test.outside", actor: "researcher", summary: "o" });

    const out = await rows<{ type: string; researcher: string | null }>(
      db,
      `select type, researcher from events where type like 'test.%' order by id`,
    );
    expect(out).toEqual([
      { type: "test.researcher", researcher: "ada@lab.org" },
      { type: "test.agent", researcher: null },
      { type: "test.outside", researcher: null },
    ]);
  });
});
