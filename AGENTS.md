# AGENTS.md — AID-Lab

Artificial Intellectual Development Laboratory: a research environment where an agent's proposals become memory only after a researcher reviews them. Start with README.md, then docs/architecture.md.

## Commands

```bash
npm run dev            # localhost:3000 (MODEL_PROVIDER=mock works without a key)
npm run lint
npm run type-check
npm run test:run       # vitest, PGlite in memory
npm run build
```

## Rules that bite

- Model output is a proposal. Never write model output as `accepted`, and never retrieve anything that isn't accepted.
- Never edit a hypothesis row's content once accepted; write a new version.
- Every state change logs an event with the right `actor`.
- Keys stay server-side. Nothing in `src/components` imports `src/lib/models`.
- Colors come from tokens in `src/app/globals.css`. Serif is only for human-written text.
- No simulated activity shown as real. ASCII or charts not drawn from data carry an "Illustrative" label.
- No claims of consciousness, training or "learning" in copy.

## Conventions

- Commits: one short lowercase sentence about why. No prefixes. `&` for and, `w/` for with.
- Branches: `TS-<id>/<slug>` from the Notion ticket.
- Decisions with trade-offs get an ADR in `docs/adr/`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
