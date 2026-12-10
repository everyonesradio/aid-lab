# ADR-0002: Postgres in production, PGlite locally

**Status:** accepted · 2026-12-10

**Context:** Memory must persist across deploys, and Vercel's filesystem is ephemeral. Development should work without provisioning anything.

**Decision:**

- `DATABASE_URL`, or `POSTGRES_URL` as set by the Supabase Marketplace integration, selects `pg`.
- Otherwise embedded PGlite in `./.data`, or in memory on Vercel / `AID_EPHEMERAL=1`, labelled "Ephemeral" in the UI.
- One SQL schema runs on both.

**Consequences:**

- Real Postgres semantics everywhere, including jsonb and transactions.
- pgvector is available later on most hosts.
- The schema uses idempotent DDL. A migration tool is needed before the first breaking change.

**Addendum, 2026-12-10: Supabase.** Production uses Supabase through the Vercel Marketplace, on its pooled (transaction-mode) connection. node-postgres reads `sslmode=require` as verify-full, and Supabase's certificates chain to Supabase's own CA, so the driver either verifies against `DATABASE_CA_CERT` or falls back to libpq's meaning of `require`: encrypted, not verified. Setting the CA is the stronger option and is on the Needs-a-person list. The app reaches Supabase only through Postgres from the server; the Supabase JS client is not used for data, so the review rules stay in one transactional code path.
