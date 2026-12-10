# ADR-0002: Postgres in production, PGlite locally

**Status:** accepted · 2026-12-10

**Context:** Memory must persist across deploys, and Vercel's filesystem is ephemeral. Development should work without provisioning anything.

**Decision:**

- `DATABASE_URL` selects `pg`.
- Otherwise embedded PGlite in `./.data`, or in memory on Vercel / `AID_EPHEMERAL=1`, labelled "Ephemeral" in the UI.
- One SQL schema runs on both.

**Consequences:**

- Real Postgres semantics everywhere, including jsonb and transactions.
- pgvector is available later on most hosts.
- The schema uses idempotent DDL. A migration tool is needed before the first breaking change.
