# Share Note

> **Not a real feature.** Style exemplar `/specify` reads to calibrate tone and density — a
> fictional, deliberately small feature at full section coverage. Copy the _compression_, not the
> content. Binding rules: [harness/\_writing-style.md](../../harness/_writing-style.md).

## Meta

- **State:** Draft
- **Category:** Sharing and templates
- **Ticket:** TD-0000
- **Author:** Claude
- **Date:** 2026-12-07
- **Updated:** 2026-12-07

## User Story

As a **teacher**, I want **a private note on a shared character**, so that **I remember which class I shared it with**.

## Description

A teacher adds one optional note (max 200 chars) to an active share of an own character and edits
it until the share ends. The note is shown in the share panel of the character editor only.
Touches UI, a server action and the App DB. No LLM call, no costs.

## Acceptance Criteria

### Functional Requirements

- FR-01: Note optional; absent → `note: null`
- FR-02: Max 200 chars after trimming; longer → rejected
- FR-03: Editable only while share is active (not expired, not manually stopped)
- FR-04: Empty string clears the note (stored as `NULL`)
- FR-05: Share panel shows the note below the invite code

### Non-Functional Requirements

- NFR-01: Note is teacher-authored free text — not logged, not sent to an LLM
- NFR-02: Note deleted with the share (no separate retention)
- NFR-03: Textarea labelled; save button keyboard operable

### Data Model

- App DB: `shared_character.note` `text` NULL, no default
- Cascades: none new — note lives on the share row

### Interfaces

- Server action `updateCharacterShareNoteAction({ characterId, note })` — `requireAuth()` before `runServerAction`, → `void`, errors see below

### Access Control

| Actor               | Permission                                   |
| ------------------- | -------------------------------------------- |
| **Teacher (owner)** | Read/write note on own active share          |
| **Other teachers**  | None — note never in school/community views  |
| **Student**         | None — note not part of the shared chat page |

### Configuration

- No feature toggle — available wherever `isSharedChatEnabled` is on

### Side Effects

- No usage tracking, no external call

### Idempotency & Error Cases

- Repeat of identical save → no change; idempotent by overwrite
- `InvalidArgumentError` → toast "Die Notiz darf maximal 200 Zeichen lang sein." — trimmed length > 200
- `ForbiddenError` → 404 page — character not owned (`verifyWriteAccess`)
- `InvalidArgumentError` → toast "Die Freigabe ist beendet." — share expired or stopped

### Behaviour Contract with Similar Surfaces

- Learning scenario share: asymmetry — no note (out of scope, see Decision 2)

### Tests

- `character-service.test.ts` → `saves the note on an active share`
- `character-service.test.ts` → `clears the note when an empty string is passed`
- `character-service.test.ts` → `throws InvalidArgumentError when the note exceeds 200 characters`
- `character-service.test.ts` → `throws ForbiddenError when the user is not the owner`
- `character-service.test.ts` → `throws InvalidArgumentError when the share has expired`

### Docs Impact

- `docs/05-domain-model.md`: `shared_character.note`

### Other Criteria

- [ ] Permissions checked in the service
- [ ] Texts in `de.json`
- [ ] A11y reviewed (WCAG 2.2 AA, frontend)
- [ ] Docs updated
- [ ] `pnpm format && pnpm lint && pnpm check-types && pnpm test` green

## Decisions

| #   | Question                           | Decision                                 |
| --- | ---------------------------------- | ---------------------------------------- |
| 1   | Visible to students?               | No — private reminder for the teacher    |
| 2   | Also for learning scenario shares? | Not now — validate with characters first |
