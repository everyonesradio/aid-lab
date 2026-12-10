# ADR-0006: The database records when each belief was held

**Status:** accepted · 2026-12-10 · TS-171

**Context:** Hypotheses keep every version, but nothing recorded when a version was in force. `reviewed_at` is the time of the last decision, which is overwritten when an accepted record is later rejected. So there was no way to ask what the lab held as accepted on a past date.

**Decision:**

- **Two columns, `accepted_at` and `superseded_at`,** on concepts, relations, hypotheses and claims (schema v4). A record was held at `t` when `accepted_at <= t < superseded_at` (or `superseded_at` is null).
- **A trigger sets them, not application code.** On insert, an accepted record gets `accepted_at = now()`; anything else arrives with both dates cleared. On update, entering `accepted` starts a new held period, leaving it (a later reject) closes it, and a hypothesis moving to `status = 'superseded'` closes its period. The trigger runs inside whatever transaction made the change, so the dates can't drift from the decision, and no code path (review, edit, artifact, consolidation, settled relations) can forget them.
- **Handover is exact.** Accepting a revision supersedes the old version and accepts the new one in one transaction, so both share `now()`. At that instant only the new version is held.
- **Backfill on migrate.** Existing accepted records take `coalesce(reviewed_at, created_at)`; seeds and artifacts were accepted on creation. A superseded version takes its successor's `accepted_at`.
- **`beliefsAt(db, t)`** (`src/lib/lab/beliefs.ts`) is the single query. Memory → Semantic and Knowledge take `?asOf=YYYY-MM-DD`, read as the end of that day in UTC. Retired hypothesis versions are left out: retiring is a decision to stop holding the line.

**Not dated yet:** questions, contradictions, procedures and the self-model. Questions have a second lifecycle (resolution) that needs its own dates; the others are rarely revised. The as-of views say they are left out.

**Rejected for now:**

- **A full history table (one row per status change).** It would keep every period, where these columns keep only the latest. It costs a second write path and a join on every read. The `events` log already holds every decision with its time, so a full history can be rebuilt from it if needed.
- **Setting the dates in `review.ts`.** Explicit, but five code paths accept records today and each one would have to remember.

**Consequences:**

- **Only the latest held period survives.** A record accepted, rejected, then accepted again shows the second period only. The log still has the first.
- **Backfilled dates are approximate** for records rejected after acceptance before v4: their earlier period is unknown and they show as never held.
- **Text is shown as it reads now.** An accepted hypothesis is never edited (a revision is a new row), so its text is exact. A concept or claim edited after acceptance shows its current wording.
- **Triggers are PL/pgSQL.** Postgres (Supabase) and PGlite both run them; the test suite covers them on PGlite.
