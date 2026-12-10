# Decisions, conflicts and assumptions

## Decisions (milestone 001)

| #   | Decision                                                        | Why                                                          |
| --- | --------------------------------------------------------------- | ------------------------------------------------------------ |
| D1  | Model output is a proposal; only accepted records are retrieved | PRD FR-07, epistemic integrity. See ADR-0003                 |
| D2  | Postgres everywhere: `pg` with `DATABASE_URL`, PGlite locally   | One schema, no Vercel filesystem for memory. ADR-0002        |
| D3  | Lexical retrieval first, with visible scores                    | Explainable baseline before embeddings                       |
| D4  | 2D SVG graph laid out on the server; no Three.js                | ADR-0001                                                     |
| D5  | Reflection is a separate structured call stored verbatim        | The answer is never rewritten; the reflection is inspectable |
| D6  | Deterministic eval suite before any model-graded one            | Free, repeatable, defines terms                              |
| D7  | No intelligence score anywhere                                  | PRD FR-13 and scientific humility                            |

## Conflicts between sources, and how they were resolved

| Conflict                                          | Sources                                              | Resolution                                                                                              |
| ------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Dark neutral surfaces vs a light editorial look   | PDF conversation vs brief and Notion brand direction | Light, per the later brief                                                                              |
| shadcn, Neo4j, LangGraph, MLflow suggested        | PDF                                                  | Deferred. The PRD doesn't require them, and Postgres covers graph and audit needs at this scale         |
| "Self-preserving" AI                              | PDF user prompt                                      | Excluded. PRD bans self-preservation and shutdown-avoidance objectives; the user can stop any operation |
| Agent persists what it extracts vs human approval | First brief (save extracted summary) vs PRD FR-07    | PRD wins: extraction is saved as a reflection, its contents as proposals                                |
| Secondary color `#858B93` for text                | Brief palette vs WCAG AA                             | Kept as `faint`; text uses `#5F656D`                                                                    |

## Assumptions (to confirm)

- Researchers sign in with Supabase Auth (email link) and must be on `AID_RESEARCHERS`; researcher events record who acted (ADR 0004). Everyone on the list sees the same lab: there are no per-researcher workspaces.
- English only.
- `claude-opus-5-5` for answers and reflection unless `ANTHROPIC_EXTRACTION_MODEL` is set.
- Agent name "Research Agent 01" is a placeholder.
- The tagline "An experiment in intelligence, memory, and discovery." is used as proposed in the PRD.
- No external sources (web, papers) yet; the UI says "Sourced: none".
