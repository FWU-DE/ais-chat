# Coding Guideline

Binding conventions for the `/implement` stage. General conventions (naming, file placement,
server actions, logging, i18n, dependencies, quality gates) are defined in
[AGENTS.md](../AGENTS.md) and not repeated here; where code belongs is described in the
[building block view](../docs/04-building-block-view.md#42-where-code-belongs).

All code must pass `pnpm lint` (ESLint, `--max-warnings 0`) and `pnpm check-types`.

## 1. Design Principles (SRP & DRY)

Judgment rules, not lint-enforced — applied from the first line, not as a cleanup step.

### Single Responsibility

A file or function does one thing. If its description needs "and", split it.

| Unit                          | Responsibility                                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Server action / route handler | Authenticate, call one service via `runServerAction` / `handleErrorInRoute`, shape the response. No business logic, no DB access. |
| Service (`*-service.ts`)      | Business rules: validation, `verify*` permission checks, orchestration of DB functions and `ai-core`.                             |
| DB function (`db*`)           | One query or transaction. No permission checks, no business rules.                                                                |
| `ai-core`                     | Provider-independent LLM access and billing per API key. No knowledge of App DB entities.                                         |
| React component               | Render a view. Data transformation lives in hooks or utils.                                                                       |

When a file gets a second, unrelated responsibility, extract a sibling before it grows.

### Don't Repeat Yourself

Logic reachable from two call sites lives in **one** place. Typical duplication risks in this
codebase:

- **Character ↔ learning scenario ↔ assistant** — sharing, copying, file handling and access
  checks are similar; reuse the shared helpers in `packages/shared/src/` (e.g. `templates`,
  `sharing`, `auth/authorization-service.ts`) instead of copying per entity.
- **Chat ↔ shared chat** — the agent loop, tools and history pruning are shared; only access,
  budget and storage differ.
- **Scheduled task ↔ manual trigger in the admin app** — both call the same route and service.

DRY applies to knowledge: keep one authoritative source and reference it. Avoid premature
abstraction — extract only when duplication exists or is imminent.

**Compare against constants and schema enums, never re-typed literals** where a typed source
exists (e.g. `userRoleSchema`, `staticModelRoleSchema`, `HELP_MODE_ASSISTANT_ID`). Typed unions
make literals safe in most places, but prefer the exported constant when one exists.

## 2. Validation & Errors

- Validate external input with Zod at the boundary (server action args, route bodies, LLM and
  external service responses).
- Throw the typed errors from `packages/shared/src/error` in services; never return error
  objects or `null` for permission failures.
- Use `try/catch/finally`, not promise `.catch()`.

## 3. Testing Conventions

Unit tests use Vitest and live next to the code (`*.test.ts`). Run the tests of the touched
package (`pnpm --filter {package} test`) after every change to a service and fix failures before
finishing. Write tests when the spec or the user asks for them.

### Structure

- **Arrange / Act / Assert** — three visually separated blocks per test.
- **One behaviour per test** — if the name needs "and", split it.
- **Shared setup in `beforeEach`** — not copy-pasted per test.
- **Names read as a sentence:** `describe('shareCharacter')` → `it('throws ForbiddenError when the user is not the owner')`.

### Mocking

- **Never mock the unit under test** — only its collaborators.
- **Mock at the boundary** — `vi.mock` the DB function modules (`../db/functions/*`), S3, `ai-core`
  and external HTTP calls; do not mock private helpers of the service.
- **Return realistic shapes** — mocks return objects matching the Drizzle select models
  (`CharacterSelectModel`, …), not `{}`.

### What to test

- **Permission checks** — the allowed case and every rejected case (owner, school, community,
  link access, suspended, teacher role).
- **Shared chat access** — active, expired and manually stopped shares; budget cap reached.
- **Budget** — rejection when the budget is used up; usage is tracked after the call.
- **Error branches** — each typed error the service can throw.
- **Side effects** — assert writes beyond the primary result (usage tracking, cascades, files).

### E2E tests

User-facing flows are covered by Playwright tests (see the `e2e-testing` skill and
[testing.md](../docs/concepts/testing.md)). Tag core journeys with `@smoke`.
