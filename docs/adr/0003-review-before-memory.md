# ADR-0003: Proposals and review before memory

**Status:** accepted · 2026-12-10

**Context:** PRD FR-07 and FR-10 require that consequential knowledge changes be accepted, edited, rejected or deferred by a person, and that the audit trail records who decided.

**Decision:**

- Every reflection writes `review_status = 'proposed'`. Retrieval reads `accepted` only.
- Hypothesis revisions are `candidate` rows that supersede the current version on acceptance.
- Researcher-saved artifacts are accepted on creation.
- All decisions are events with `actor = 'researcher'`.

**Consequences:**

- The agent can't silently drift its own memory.
- The review queue is work, so the Observatory tracks review coverage.
- Bulk "accept all" exists per reflection.
