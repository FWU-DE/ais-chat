# Tasks: {Feature Name}

<!-- Ordered, dependency-aware checklist. Each task small and independently verifiable.
     Delete tasks that don't apply. -->

## Meta

- **State:** Draft
- **Plan:** [plan-{slug}.md](./plan-{slug}.md)
- **Date:** {YYYY-MM-DD}

## Tasks

### Data Model

- [ ] T-01: Change schema in `{packages/shared | packages/api-database}/…/schema.ts`
- [ ] T-02: Generate migration (`pnpm db:generate`) and apply (`pnpm db:migrate`)
- [ ] T-03: Add/adjust DB functions in `{…}/db/functions/{entity}.ts`

### Logic

- [ ] T-04: Write failing unit tests for `{module}-service.ts`
- [ ] T-05: Implement `{module}-service.ts` until tests pass
- [ ] T-06: Add server action / route handler (auth, Zod validation, `runServerAction`)

### UI

- [ ] T-07: Create/adjust page or component (reuse `packages/ui`)
- [ ] T-08: Add texts to `de.json`
- [ ] T-09: Accessibility pass (labels, keyboard, focus, confirmation dialogs)
- [ ] T-10: E2E test for the user-facing flow

### Admin

- [ ] T-11: Configuration in the admin app (feature toggle, settings)

### Wrap-up

- [ ] T-12: Update docs (domain model, building blocks, runtime view, glossary, concepts)
- [ ] T-13: Set spec State to `Implemented`, fold relevant plan details into the spec, delete plan and tasks
- [ ] T-14: `pnpm format && pnpm lint && pnpm check-types && pnpm test` green (check exit codes)
