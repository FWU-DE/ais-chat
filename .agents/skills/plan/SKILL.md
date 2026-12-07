---
name: plan
description: 'Create a technical implementation plan for an approved spec (stage 3 of spec-driven development). Use when the user says /plan or asks how a specified feature should be implemented.'
---

# /plan — Implementation Plan

## Read first

- The spec `specs/{NN-category}/{NN}-{slug}.md`
- `specs/templates/_TEMPLATE.plan.md`
- `docs/04-building-block-view.md` (where code belongs), `docs/05-domain-model.md`
- `harness/_code.md`, `harness/_styling.md` (if UI)
- Relevant concepts in `docs/concepts/` and ADRs in `docs/adrs/`

## Steps

1. Map every acceptance criterion to the affected files (data model, DB functions, services, ai-core, chat tools, UI, admin, translations, docs).
2. Reuse existing services, components and helpers; name them. New abstractions only when duplication exists.
3. Decide data model changes and the migration (see the `db-migration` skill).
4. List open questions and risks; ask the user about open questions.
5. If the plan introduces an architecture decision with alternatives (new service, library, storage), propose an ADR.
6. Write `specs/plan-{slug}.md` and set the spec State to `Planned`.

Stop there. Do not start `/tasks` or write code.
