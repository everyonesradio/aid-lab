# Architecture

## Shape

```
browser ── Next.js App Router (server components + route handlers)
              │
              ├── src/proxy.ts     sign-in gate (Supabase Auth + researcher list)
              ├── src/lib/auth     policy, session, request context
              ├── src/lib/lab      domain: pipeline, retrieval, review, evaluation, views
              ├── src/lib/models   ModelProvider: anthropic | ollama | mock
              └── src/lib/db       Db: pg | PGlite (local file) | PGlite (memory)
```

One SQL schema (`src/lib/db/schema.ts`) runs on both drivers. Migrations are idempotent `create … if not exists`; `migrate()` runs on first use and seeds the six founding questions and the system self-model once.

## A research turn (`runTurn`, `src/lib/lab/pipeline.ts`)

Streamed to the client as NDJSON (`src/lib/lab/events.ts`).

1. Save the researcher's message (`user.saved`). It survives any later failure.
2. Retrieve accepted records matching the message (`context`, with scores).
3. Stream the answer from the provider (`delta`…). The system prompt lists the retrieved records by code and tells the model to cite only those.
4. Save the agent message with `context_refs`, stop reason and usage (`agent.saved`), log `response.saved`.
5. **Reflection**: a second, structured call (`ExtractionSchema`) reads the exchange. Its output is stored verbatim as a `reflections` row and applied as **proposals** (`extraction.saved`). A failure here is logged (`reflection.failed`); the answer stays.

Stop: the client aborts the fetch; the server keeps any partial answer marked `stopped`, logs `response.stopped` and skips reflection.

Consolidation (`consolidateSession`) rereads a whole session against accepted memory and proposes revisions, links, contradictions, question resolutions, procedures and self-model entries.

## Review model (PRD FR-07)

- Every knowledge table has `review_status`: `proposed | accepted | rejected | deferred`.
- Model output is always `proposed`. Retrieval (`retrieveContext`) reads `accepted` only.
- Seeds, sessions' own questions and researcher-saved artifacts are `accepted` on creation: saving is the approval.
- A hypothesis is never edited in place. A proposed revision is a new row with `status = 'candidate'` pointing at the version it would replace; accepting it marks the old row `superseded`. Editing an accepted hypothesis writes a new version with `source = 'user'`.
- A proposed question resolution is stored in `questions.proposed_resolution` and applied only on accept.
- Relations become accepted once both ends are accepted; rejecting a record rejects its relations.
- Every decision is an event with `actor = 'researcher'`. Deleting writes a snapshot to the log (FR-10, FR-12).

Code: `src/lib/lab/knowledge.ts` (proposals), `src/lib/lab/review.ts` (decisions, edit, delete, artifacts).

## Retrieval

Lexical, IDF-weighted, length-dampened (`src/lib/lab/retrieval.ts`). Chosen because every score is explainable in the UI and it gives a baseline. Embeddings (pgvector) are the next step and should be adopted only if `memory-v1` and a semantic suite show they beat this.

## Models

`ModelProvider` (`src/lib/models/types.ts`) has two methods: `streamText` and `generateObject(schema)`.

- **anthropic**: `claude-opus-5-5` by default (`ANTHROPIC_MODEL`), streaming with server-side fallback, structured output via `messages.parse` + zod. Refusals and truncation become typed `ModelError`s.
- **ollama**: native `/api/chat`, JSON-schema `format` for structured output. Untested against a live server here.
- **mock**: deterministic, labelled simulated everywhere.

Swapping to a local open-weight model is `MODEL_PROVIDER=ollama`. Nothing outside `src/lib/models` knows which provider is active.

## API

| Route                                 | Purpose                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| `POST /api/sessions`                  | open a session (`focusQuestionId` or `question`)                                       |
| `PATCH /api/sessions/[id]`            | rename                                                                                 |
| `POST /api/sessions/[id]/turns`       | run a turn, NDJSON stream                                                              |
| `POST /api/sessions/[id]/consolidate` | consolidation reflection                                                               |
| `POST /api/sessions/[id]/artifacts`   | researcher saves an observation / claim / conclusion / question / hypothesis / concept |
| `POST /api/records/[ref]`             | `{action: accept                                                                       | reject | defer}` |
| `PATCH /api/records/[ref]`            | edit (accepts a proposal; versions a hypothesis)                                       |
| `DELETE /api/records/[ref]`           | delete (hypothesis: whole lineage)                                                     |
| `POST /api/reflections/[id]/review`   | accept or reject everything one reflection proposed                                    |
| `POST /api/evaluations`               | run `memory-v1`                                                                        |
| `GET /api/export`                     | everything as JSON                                                                     |

Every route needs a signed-in researcher (401 signed out, 403 not on `AID_RESEARCHERS`). `src/proxy.ts` is the first gate; `withResearcher` (`src/lib/auth/session.ts`) checks again in each handler and records the researcher's email on the events it writes. Sign-in lives under `/auth` (`login`, `callback`, `signout`). See ADR 0004.
