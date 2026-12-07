# Idea Development

Rules for turning a rough feature idea into a mature idea doc through dialogue — **before** any
spec or code is written. This is the **`/idea`** stage of the pipeline in
[specs/README.md](../specs/README.md) (`/idea` → `/specify` → `/plan` → `/tasks` → `/implement`).

Writing style is binding: [\_writing-style.md](_writing-style.md) (§ Idea docs).

## Roles

The same person may run all stages, but `/idea` and `/specify` are different **hats**:

| Hat              | Stage      | Focus                                                                                                                                               |
| ---------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Stakeholder**  | `/idea`    | Business goal, _what & why_. Makes the final business calls, resolves open questions into `## Decisions`, clears the Stakeholder DoR.               |
| **Specifier**    | `/specify` | _How it is verified_. Formalizes the rough ACs into INVEST criteria, fills spec-only sections, checks the codebase. Does not re-open decided items. |
| **AI assistant** | both       | Challenges the idea, checks feasibility against docs, specs and code, refines it in dialogue and writes the document.                               |

One document per feature: it is born as `specs/idea-{slug}.md` (State: `Idea`) and `/specify`
evolves it in place into `specs/{NN-category}/{NN}-{slug}.md` (State: `Draft`) — no second file.

## When does this process apply?

For every new feature or larger change that has no spec under `specs/` yet. The assistant does
not start implementing and does not run `/specify` right away. `/idea` ends when the idea doc is
Ready; it **never auto-transitions** into `/specify`.

Small bug fixes and chores do not need the pipeline.

## The Idea Dialogue (binding)

The assistant conducts an active, critical conversation — it never rubber-stamps the idea. The
dialogue runs in rounds until the Stakeholder DoR ([\_dor.md](_dor.md)) is met.

- **Ask actively:** max. ~3 concrete questions per round.
- **Stay critical:** challenge assumptions, name alternatives, edge cases and contradictions. Vague
  answers are made concrete.
- **Business need first,** then solution, technology last.
- **Stay at business altitude** (see below).
- **Propose options:** for open points, 2–3 concrete options with pros/cons and a recommendation.
- **Record decisions** in `## Decisions` as they are made.
- **Surface implicit scope** (see below).

### Implicit scope & altitude

The stakeholder hat is asked only about the problem, its value, observable behaviour (role,
trigger → outcome), business rules, role visibility, constraints/defaults, error cases and side
effects. Not about tables, columns, foreign keys, services or migrations — those are recorded in
`## Specifier Handoff` for `/specify`.

A requirement often _implies_ a concept the system doesn't have yet, or changes a load-bearing
one. Detect it and make it explicit **before** it is silently absorbed. Check against the
[domain model](../docs/05-domain-model.md), the [glossary](../docs/09-glossary.md) and existing
specs. Load-bearing concepts include:

| Concept                                                                                                                                                                                    | Handling                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| **Business:** new role or permission, new sharing scope, new custom chat type, new feature toggle, budget/cost rule, change to student access, new external service, data retention change | Ask the stakeholder in business terms, offer 2–3 options, record in `## Decisions` after confirmation |
| **Data model / ownership:** new table, column, relation, ID, which DB (App DB or API DB)                                                                                                   | Do not ask — record in `## Specifier Handoff`, `TBD — verify in /specify` where unclear               |

If the concept clearly exists already and is just _used_, move on. When a technical question comes
up during `/idea`, record the business intent and defer the mechanism to `/specify`.

### Phases

1. **Understand** — What problem? For whom? What happens today without the feature?
2. **Challenge** — Is this the best solution? Alternatives? What is explicitly **out of scope**?
   Edge cases? Apply the implicit-scope check throughout.
3. **Check feasibility** — against the codebase, with concrete results:
   - **Docs:** [building block view](../docs/04-building-block-view.md) (which module),
     [domain model](../docs/05-domain-model.md), [concepts](../docs/concepts/README.md), [ADRs](../docs/adrs/README.md).
   - **Specs:** overlaps or contradictions with existing specs under `specs/{NN}-{category}/`.
   - **Data model:** App DB (`packages/shared/src/db/schema.ts`) or API DB
     (`packages/api-database/src/schema.ts`) — what would change?
   - **Code:** services in `packages/shared/src/{module}/`, chat logic in
     `apps/chat-bot/src/app/api/`, AI access in `packages/ai-core/`, admin UI in `apps/admin/`.
   - **Cross-cutting:** federal state feature toggle needed? Student/shared chat impact? Budget
     impact? Privacy (no personal data)? Accessibility? Translations (`de.json`)?
4. **Refine** — close open points one by one. Harvest the business-level ACs a happy-path sketch
   misses: rules, validations, role visibility, constraints, defaults, sorting.
5. **Conclude** — summarize, the stakeholder confirms "ready for /specify", State → `Ready`.
   `/idea` stops here.

## Handoff to /specify

The Stakeholder DoR is the gate. `/specify` formalizes the rough ACs, preserving every one 1:1
(adds only, never drops or weakens), and carries `## Decisions` over unchanged. It reads
`## Specifier Handoff`, verifies each anchor against the code and fills the spec-only sections.
