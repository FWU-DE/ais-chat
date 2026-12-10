---
name: spec
description: Define the scope and acceptance criteria for a significant AIS.chat change before planning. Use when asked to write a feature spec.
---

# Spec — Define the change

## Read first

- The [shared rules](../../../specs/README.md#shared-rules) and [spec template](../../../specs/templates/spec.md).
- The related specs, relevant [concept docs](../../../docs/concepts/README.md), and code that defines the current behavior.

## Steps

1. Run the idea dialogue (understand → challenge → check feasibility → refine → conclude), max. ~3 questions per round, options with a recommendation for open points.
2. Identify who needs the change, what happens today, and what should happen instead. Agree on what is in and out of scope. If the request combines several independent changes, agree on which to specify first.
3. Check assumptions against the code and existing specs. Use the terms the product already uses. If the request conflicts with an existing requirement, point out the conflict and ask the user to choose; don't silently drop or weaken the requirement.
4. Write one observable outcome per acceptance criterion. Give each criterion an ID (`AC-1`, `AC-2`, …), a starting condition or action, and a clear pass/fail outcome. For an error case, say what the user or caller sees. When several criteria have the same outcome, write that outcome in identical words, so a difference in wording always means a difference in behavior. Keep each criterion and its own condition; align the wording instead of merging or removing criteria.
5. Check which cross-cutting concerns apply: roles and permissions, private vs. shared chats, validation and error cases, federal-state settings, data retention, usage and cost, and UI accessibility and translations. Record the relevant requirements; leave implementation choices for the plan.
6. Create `specs/<slug>.md` using the requirements sections of the template. Record decisions about the behavior; leave delivery details, such as dependencies on other work, for the plan. List unresolved points in an extra `## Open questions` section after Decisions; it exists only during review and is removed before the spec PR merges. Update an active spec only for the same change; for a follow-up to shipped behavior, write a new spec and link to the earlier one if available.

## The Idea Dialogue (binding)

The assistant conducts an active, critical conversation — it never rubber-stamps the idea. The
dialogue runs in rounds until requirements are clear.

- **Ask actively:** max. ~3 concrete questions per round.
- **Stay critical:** challenge assumptions, name alternatives, edge cases and contradictions. Vague
  answers are made concrete.
- **Business need first,** then solution, technology last.
- **Stay at business altitude:** agree on outcomes and constraints; leave implementation choices for `@plan`.
- **Propose options:** for open points, 2–3 concrete options with pros/cons and a recommendation.
- **Record decisions** in `## Decisions` as they are made.
- **Surface implicit scope** (well defined out-of-scope).

## Additional Considerations

- Are there any Privacy, A11y or Performance expectations that should be fullfilled? Only if concrete
- Data model impact — App DB / API DB, tables/columns, migration needed?
- Code to reuse/extend named (services, components, tools) — not greenfield

## Gate

- [ ] Every requirement agreed in the idea dialogue can be traced to the spec; none was dropped or weakened
- [ ] Conflicts surfaced to the user, not silently resolved — both criteria quoted, options offered, decision recorded
- [ ] ACs pass INVEST — atomic and testable above all
- [ ] Criteria with the same outcome use identical wording for it; any difference in wording reflects a real difference in behavior
- [ ] Error cases state what the user or caller sees, including status codes or error types when they are part of the contract
- [ ] Relevant differences between similar surfaces are explicit (e.g. private vs. shared chats or federal-state settings)
- [ ] The template's requirements and impact sections cover the applicable concerns; mark the rest not applicable. Leave schema and other implementation choices for `@plan`
- [ ] Documentation affected by the change is identified, or no impact is recorded

## Handoff

Present the spec and call out questions that block planning. Once the user approves the draft, offer to open a draft spec-only PR for team review. Get explicit authorization before committing, pushing, or opening the PR. Team approval of the spec PR is the gate for `@plan`; opening the PR alone does not clear it. Do not write a plan or change application code in this phase.
