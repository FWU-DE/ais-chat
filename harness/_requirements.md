# Acceptance Criteria Conventions

How to write good, testable acceptance criteria. Folder structure, spec schema and State values
are defined in [specs/README.md](../specs/README.md) and not repeated here.

Writing style is binding: [\_writing-style.md](_writing-style.md) (§ Specs).

## Domain Vocabulary & Model (binding)

- Use the terms of the [glossary](../docs/09-glossary.md) (e.g. character, not "dialogue partner"
  or "persona"; shared chat, not "student chat"). Do not invent synonyms.
- Check the [domain model](../docs/05-domain-model.md) for existing entities and relations. A new
  AC that contradicts it is a conflict to surface, not to resolve silently.

## Cross-Cutting Concerns (binding)

Check this list for every new or changed feature:

### Authentication & authorization

- Server actions authenticate before `runServerAction`; route handlers authenticate explicitly. State which.
- Permission checks live in services via `verify*`/`allowedTo*` functions (see [authentication-and-authorization.md](../docs/concepts/authentication-and-authorization.md)). State the check per action: owner, school, community, link access, official template, teacher role.
- Shared chats: state how the invite code and expiry are checked; students never see teacher data.
- Admin app: state the required role (`Admin` or `Editor`).
- API (`apps/api`): state the API key check and the status codes (401 missing, 403 invalid).

### Federal state configuration

- New optional feature → state the feature toggle in `federalState.featureToggles` and its default.
- Behaviour that differs per federal state (budgets, models, templates, design) is stated explicitly.

### Budget & costs

- Every LLM, tool or speech call that causes costs states where usage is tracked
  (`conversation_usage_tracking`, `shared_*_usage_tracking`, API DB per API key) and whether the
  budget is checked before the call.

### Privacy

- No personal data (names, e-mail) is stored or sent to Sentry. State what user content is stored
  and how long (chat retention per federal state).
- User content sent to an LLM provider is stated.

### Validation & errors

- Input from outside (requests, LLM responses, external services) is validated with Zod (see
  [external-data-validation.md](../docs/concepts/external-data-validation.md)).
- Each error path states the error type (`InvalidArgumentError`, `ForbiddenError`,
  `NotFoundError`, …) and what the user sees (see [error-handling.md](../docs/concepts/error-handling.md)).

### UI

- Accessibility (WCAG 2.2 AA): labels, keyboard operation, focus, contrast.
- All texts in `apps/chat-bot/messages/de.json`; shared chat texts also in the other language files.
- Responsive: mobile, tablet, desktop (see [ui-layout.md](../docs/concepts/ui-layout.md)).

### Logging & metrics

- Use the logging functions, never `console.*`; state the level for new business-relevant events
  (see [observability.md](../docs/concepts/observability.md)).

## Anchoring in Code (binding)

The spec reflects what **is**, not what is assumed.

- Name **verifiable anchors**: file paths for critical behaviour, exact error messages (German UI
  text), exact status codes, feature toggle names, env vars.
- **Overgeneralization check** — if a spec claims "all X do Y" (e.g. "every custom chat can be
  shared with students"), search the code for counterexamples (assistants cannot) and narrow the
  claim or document the exception.

## Common Gaps (binding)

### Side effects

- Writes beyond the primary mutation, e.g. `lastUsedModel`, usage tracking rows, chunks created
  on first use of a link.
- **Cascades** — `ON DELETE CASCADE` stated in both directions ("deleting a character deletes its
  conversations").
- **Caches** — TTL and invalidation (e.g. DB query cache, [ADR-006](../docs/adrs/adr-006-query-caching.md)).
- **Cleanup** — data removed by scheduled tasks (see [ADR-010](../docs/adrs/adr-010-scheduled-tasks.md)).

### Asymmetries across similar surfaces

Where similar surfaces exist, state whether they behave identically or document the asymmetry:

- chat vs. shared chat (budget, stored messages, tools)
- character vs. learning scenario vs. assistant
- chatbot vs. public API (`apps/api`)
- admin vs. editor role

### Maintenance

- Does the feature need cleanup by a scheduled task? Does it affect the chat retention?

## INVEST

- **I**ndependent — reference other specs only when required ("see `{NN}-{slug}.md`").
- **N**egotiable — describe behaviour, not implementation.
- **V**aluable — each criterion delivers value to a user or the business.
- **E**stimable — concrete enough to estimate.
- **S**mall — atomic: one verifiable statement per criterion.
- **T**estable — clear pass/fail.

### Phrasing

- ✅ "`FR-02`: Share with `expiredAt` in the past → message rejected, toast `"{message}"`."
- ❌ "The system handles expired shares." (what does "handle" mean?)

## Criterion IDs and Tests

- Criteria are numbered per group: `FR-01`, `NFR-01`.
- `### Tests` lists the test file and the test name per criterion. Tests do not carry IDs; the
  spec references them by name, e.g. `character-service.test.ts` → `throws ForbiddenError when …`.
