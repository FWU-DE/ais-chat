---
name: implement
description: 'Implement a feature from its task list (stage 5 of spec-driven development). Use when the user says /implement or asks to implement a planned feature.'
---

# /implement — Implementation

## Read first

- `specs/tasks-{slug}.md`, `specs/plan-{slug}.md` and the spec
- `AGENTS.md`, `harness/_code.md`, `harness/_styling.md` (if UI), `harness/_dev-docs-conventions.md`

## Steps

1. Work through the tasks top to bottom; check off each task as soon as it is done.
2. Follow the spec exactly. If the spec turns out to be wrong or incomplete, stop and ask the user — then update the spec before continuing.
3. Run the tests of the touched package after each service change.
4. Update `docs/` as listed under `### Docs Impact` in the spec.
5. Run `pnpm format && pnpm lint && pnpm check-types && pnpm test` and check the exit codes.
6. Set the spec State to `Implemented`, fold relevant plan details into the spec, check off the acceptance criteria, and delete `plan-{slug}.md` and `tasks-{slug}.md`.
