# {Feature Name}

<!-- Hints are for the author; delete every hint, placeholder and unused row before saving.
     Style is binding: harness/_writing-style.md § Specs. One criterion per line,
     no restating, no filler. Drop any subsection that does not apply (except Other Criteria).
     Placeholders use {curly braces} — never angle brackets. -->

## Meta

- **State:** Draft
- **Category:** {see specs/README.md}
- **Ticket:** TD-{number}
- **Author:** {name}
- **Date:** {YYYY-MM-DD}
- **Updated:** {YYYY-MM-DD}

## User Story

As a **{role}**, I want **{capability}**, so that **{benefit}**.

## Description

<!-- 2-4 sentences: what it does, who uses it, affected areas (UI / server actions / API / data model / scheduled task). -->

## Acceptance Criteria

### Functional Requirements

<!-- INVEST: atomic, testable, behaviour not implementation. -->

- FR-01:

### Non-Functional Requirements

- NFR-01: {privacy/retention | logging | A11y | performance}

### Data Model

- {App DB | API DB}: `{table}.{column}` `{type}` {constraints, default}
- Cascades: {on delete of X → Y}

### Interfaces

<!-- Server actions, route handlers, API routes, chat tools. -->

- Server action `{name}` — auth {requireAuth | none}, args {…}, → {result}, errors {type: message}
- `{METHOD} /api/{route}` — auth {…}, body {…}, → {status}, errors {status}

### Access Control

| Actor | Permission |
| ----- | ---------- |
|       |            |

### Configuration

- Feature toggle `featureToggles.{name}`, default {true | false}
- {per federal state differences}

### Side Effects

<!-- Costs/usage tracking, non-primary writes, cascades, cache, cleanup, external calls, logs. -->

-

### Idempotency & Error Cases

- Repeat of {action} → {effect}
- `{ErrorType}` → {what the user sees, exact German text} — {when}

### Behaviour Contract with Similar Surfaces

<!-- Only for genuinely similar surfaces (chat vs. shared chat, character vs. learning scenario, chatbot vs. API). -->

- {other surface}: {identical | asymmetry: …}

### Tests

<!-- Test file → test name. E2E for user-facing flows. -->

- `{file}.test.ts` → {test name}
- E2E `{file}.test.ts` → {test name}

### Docs Impact

- {docs/05-domain-model.md | docs/04-building-block-view.md | docs/06-runtime-view.md | docs/09-glossary.md | concept | ADR | none}

### Other Criteria

- [ ] Permissions checked in the service
- [ ] Texts in `de.json`
- [ ] A11y reviewed (WCAG 2.2 AA, frontend)
- [ ] Docs updated
- [ ] `pnpm format && pnpm lint && pnpm check-types && pnpm test` green

## Decisions

| #   | Question | Decision |
| --- | -------- | -------- |
| 1   |          |          |

## Dependencies

| Dependency | Purpose | Version | Status |
| ---------- | ------- | ------- | ------ |
|            |         |         |        |
