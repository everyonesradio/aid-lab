# ADR-0004: Supabase Auth for identity, with a researcher list

**Status:** accepted · 2026-12-10

**Context:** Milestone 001 had no sign-in; the deployment relied on Vercel deployment protection. Milestone 002 needs real researchers, and FR-10 wants the audit trail to say which person decided, not just that "a researcher" did. Supabase is already the Postgres (ADR 0002).

**Decision:**

- **Supabase Auth for identity only.** Email magic link (PKCE). Data still goes through `pg` on the server; the Supabase JS client is not used for data, so there is no row-level security to keep in step with the schema.
- **A researcher list, not open sign-up.** `AID_RESEARCHERS` (comma-separated emails) is checked before a link is sent and again on every request. A Supabase account alone opens nothing. The sign-in form answers the same way for every address, so it doesn't reveal the list.
- **Two gates.** `src/proxy.ts` redirects pages to `/auth/login` and answers the API with 401/403. Each route handler (`withResearcher`) and the lab layout check again, so a proxy bypass doesn't open the data.
- **Fail closed on Vercel.** Without Supabase config the lab is closed there. Locally, sign-in is off when Supabase isn't configured or `AID_AUTH=off`; the sidebar says so.
- **Attribution.** `events.researcher` (schema v2) holds the email for events with `actor = 'researcher'`, set from request context (AsyncLocalStorage) by `withResearcher`.

**Rejected:** Vercel deployment protection as the only gate (no per-person identity); Supabase RLS with client-side queries (a second permission model next to the review rules); tRPC (no gain for nine route handlers).

**Consequences:**

- Adding a researcher is an env change and a redeploy. Fine for a small lab; a table comes later if the list grows.
- The magic link must open in the browser that asked for it (PKCE). The callback also accepts `token_hash` links if the email template is changed.
- Supabase's Site URL and redirect URLs must include every host that signs in, previews included.
