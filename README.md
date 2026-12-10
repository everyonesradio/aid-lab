# AID-Lab

**Artificial Intellectual Development Laboratory.** An experiment in intelligence, memory, and discovery.

A researcher and an agent investigate questions together. After every answer the agent reflects in a separate model call and _proposes_ what the lab should remember: concepts, hypotheses, questions, contradictions, revisions. A researcher accepts, edits, rejects or defers each proposal. Only accepted records are retrieved into later sessions. Every record has a code (`C-014`, `H-007`), a source and a history.

Memory here is rows in Postgres retrieved into the model's context. It is not training, and nothing in this product claims consciousness.

## Milestone 001: what works

| Stage          | Screen                                   | What it does                                                                                                                                                                                        |
| -------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 Observe     | Overview (`/`)                           | Instrument panel: agent and memory state, accepted records, pending review, founding questions, log, indicators                                                                                     |
| 01 Observe     | Research Log (`/log`)                    | Every event by day, filterable by kind and actor (human / agent / system)                                                                                                                           |
| 02 Investigate | Research (`/research`, `/research/[id]`) | Open sessions from a held question or a new one; search; rename. Notebook with streamed answers, retrieved context with scores, stop, reflection cards with review, save-as-artifact, consolidation |
| 03 Reflect     | Memory & Reflection (`/memory`)          | Review queue; episodic, semantic (hypotheses with every version), procedural, self-model and raw reflection views; edit and delete                                                                  |
| 03 Reflect     | Knowledge (`/knowledge`)                 | 2D force-laid graph (server-computed), filters, list view, inspector with links, versions and provenance                                                                                            |
| 04 Develop     | Observatory (`/observatory`)             | Defined indicators, deterministic `memory-v1` evaluation runs vs a baseline, per-session trajectory                                                                                                 |
| System         | Identity (`/identity`)                   | The brand system                                                                                                                                                                                    |

`GET /api/export` downloads every table as JSON.

## Run it

```bash
nvm use            # Node 22
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY
npm run dev
```

Without a key, run with `MODEL_PROVIDER=mock`: every write path works, and the UI labels all output as simulated.

Persistence picks itself:

| Condition                                              | Store                        | Label                        |
| ------------------------------------------------------ | ---------------------------- | ---------------------------- |
| `DATABASE_URL` or `POSTGRES_URL` set                   | Postgres (`pg`)              | Postgres                     |
| local, no `DATABASE_URL`                               | embedded PGlite in `./.data` | Local                        |
| on Vercel without `DATABASE_URL`, or `AID_EPHEMERAL=1` | in-memory PGlite             | Ephemeral (warned in the UI) |

Sign-in is Supabase Auth by email link, limited to the addresses in `AID_RESEARCHERS` ([ADR 0004](docs/adr/0004-supabase-auth.md)). Locally it's on when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set; `AID_AUTH=off` turns it off. On Vercel it's always on, and the lab stays closed if Supabase isn't configured.

Deploying to Vercel needs a Postgres, `ANTHROPIC_API_KEY`, the Supabase public URL and key, and `AID_RESEARCHERS`. Production uses Supabase from the Vercel Marketplace, which sets `POSTGRES_URL`; any other Postgres works through `DATABASE_URL`. Keys are read only on the server.

## Checks

```bash
npm run lint && npm run type-check && npm run test:run && npm run build
```

## Read next

- [docs/architecture.md](docs/architecture.md): the turn pipeline, model providers, storage, review model
- [docs/evaluation.md](docs/evaluation.md): what is measured and what is not
- [docs/brand.md](docs/brand.md): identity system and reasoning
- [docs/decisions.md](docs/decisions.md): decisions, conflicts between sources, assumptions
- [docs/adr/](docs/adr/): architecture decision records
