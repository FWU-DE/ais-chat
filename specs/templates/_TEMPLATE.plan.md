# Plan: {Feature Name}

<!-- Delete hints and unused sections before saving. Style: harness/_writing-style.md. -->

## Meta

- **State:** Draft
- **Spec:** [{NN}-{slug}.md](./{NN-category}/{NN}-{slug}.md)
- **Date:** {YYYY-MM-DD}

## Description

One paragraph: what is built and the technical approach.

## Affected Areas

| Area         | Files                                                                      |
| ------------ | -------------------------------------------------------------------------- |
| Data model   | `packages/shared/src/db/schema.ts` / `packages/api-database/src/schema.ts` |
| DB functions | `packages/shared/src/db/functions/{entity}.ts`                             |
| Services     | `packages/shared/src/{module}/{module}-service.ts`                         |
| AI           | `packages/ai-core/src/{…}`                                                 |
| Chat / tools | `apps/chat-bot/src/app/api/{…}`                                            |
| UI           | `apps/chat-bot/src/app/{…}`, `apps/chat-bot/src/components/{…}`            |
| Admin        | `apps/admin/src/app/{…}`                                                   |
| Translations | `apps/chat-bot/messages/de.json`                                           |
| Docs         | `docs/{…}`                                                                 |

## Data Model

- New/changed tables and columns, defaults for existing rows
- Migration: `pnpm db:generate` in the DB package (see the `db-migration` skill)

## Interfaces

- Server actions (auth before `runServerAction`), route handlers, API routes
- Validation schemas (Zod)

## Logic

- Service functions and permission checks (`verify*`)
- Feature toggle and federal state configuration
- Costs and usage tracking

## UI

- Pages/components, reuse of `packages/ui`
- Accessibility (labels, focus, confirmation for destructive actions)

## Open Questions

| #   | Question | Answer |
| --- | -------- | ------ |
| 1   |          |        |

## Risks

| Risk | Mitigation |
| ---- | ---------- |
|      |            |

## Rollout

- Backward compatibility, defaults for existing data, feature toggle default
