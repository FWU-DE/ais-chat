# Definition of Ready — both gates

Two gates, one per stage. `/idea` clears the **Stakeholder DoR** (gates `/specify`); `/specify`
clears the **Specifier DoR** (gates `/plan`). Load only the gate you are clearing.

Rules behind the checks: [\_ideas.md](_ideas.md) (dialogue, altitude, implicit scope) and
[\_requirements.md](_requirements.md) (INVEST, cross-cutting concerns, anchoring in code). Section
shapes come from the templates — this file does not restate them.

## Stakeholder DoR (gate: `/idea` → `/specify`)

Ready only when **every** box is true, each verified against the codebase — no self-certification.

### Content & scope

- [ ] User story is one sentence with a concrete beneficiary (teacher, student, administrator, external application) — no "user"
- [ ] Problem → solution chain stated (today → changes → success signal)
- [ ] At least one explicit out-of-scope bullet

### Behaviour (rough ACs — `/specify` formalizes, preserving each 1:1)

One observable behaviour per bullet, named role, trigger → outcome. A concern that does not apply
gets one `n/a — {reason}` bullet.

- [ ] Happy path: one bullet per action/state
- [ ] Business rules & validations
- [ ] Role visibility — what each role sees and must not see (incl. students in shared chats)
- [ ] Constraints & defaults — limits, sorting, defaults
- [ ] Error cases — one bullet each, with the message the user sees
- [ ] Side effects — costs/budget, stored data, deletion, external calls
- [ ] Idempotency — stated, including "not idempotent, because…"

### Access & configuration

- [ ] Per action: which roles may, which are blocked
- [ ] Federal state configuration: feature toggle needed? Differences per federal state?
- [ ] Admin-only actions flagged

### Non-functional (stakeholder expectations only)

- [ ] Privacy / retention, if data is stored or sent to an LLM
- [ ] A11y / usability need, as a user need
- [ ] Performance expectation, only if concrete

### Specifier Handoff (assistant-filled)

- [ ] Specs and docs reviewed — files, and aligns-with vs supersedes-which-AC
- [ ] Data model impact — App DB / API DB, tables/columns, migration needed
- [ ] Code to reuse/extend named (services, components, tools) — not greenfield
- [ ] Mechanics recorded: auth check, authorization (`verify*` functions), feature toggle, translations, similar surfaces. `TBD — verify in /specify` beats a guess.

### Verification

- [ ] Existing tests that would break are named
- [ ] Implicit scope cleared — every new or redefined load-bearing concept surfaced, confirmed and recorded
- [ ] `## Decisions` filled — every open question decided or explicitly out of scope
- [ ] Altitude held — no data-model rows in `## Decisions`
- [ ] Stakeholder has explicitly said "ready for /specify"

## Specifier DoR (gate: `/specify` → `/plan`)

- [ ] AC preservation verified — every idea AC present and formalized, 1:1 trace, none dropped or weakened
- [ ] Conflicts surfaced to the user, not silently resolved — both criteria quoted, options offered, decision recorded
- [ ] `## Decisions` carried over unchanged; new decisions only appended and flagged
- [ ] ACs pass INVEST — atomic and testable above all
- [ ] Exact error types, status codes and user messages per code path
- [ ] Asymmetries stated for similar surfaces (e.g. chat vs. shared chat, character vs. learning scenario)
- [ ] Gap sections filled — Non-Functional, Data Model, Interfaces, Access Control, Side Effects, Tests, Other Criteria
- [ ] Docs impact listed (domain model, building blocks, runtime view, glossary, concepts, ADR)
- [ ] Idea doc deleted once promoted into the category folder
