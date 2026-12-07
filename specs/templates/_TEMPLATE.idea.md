# {Feature Name}

<!-- Hints are for the author; delete every hint, placeholder and unused row before saving.
     Style is binding: harness/_writing-style.md § Idea docs. Terse beats complete sentences.
     Placeholders use {curly braces} — never angle brackets. -->

## Meta

- **State:** Idea
- **Category:** {see specs/README.md}
- **Ticket:** TD-{number}
- **Author:** {name}
- **Date:** {YYYY-MM-DD}
- **Updated:** {YYYY-MM-DD}

## User Story

As a **{teacher | student | administrator | external application}**, I want **{capability}**, so that **{benefit}**.

## Problem → Solution Chain

- **Today:** {the concrete pain}
- **Changes:** {what the feature introduces}
- **Success signal:** {observable}

## Out of Scope

- {explicit exclusion}

## Behaviour

<!-- One observable behaviour per bullet: named role, trigger → outcome. No prose.
     Coverage required by the DoR: happy path, business rules, role visibility,
     constraints/defaults, error cases, side effects, idempotency.
     Concern that doesn't apply: one bullet "n/a — {reason}". -->

- **{role}** {action} → {outcome}
- **{role}** sees {data}, not {data}
- {rule | limit | default}
- If {condition} → {what the user sees}
- Repeat of {action} → {effect} (idempotency)
- Side effect: {costs | stored data | deletion | external call}

## Access & Configuration

<!-- Business rules only. Mechanisms → Specifier Handoff. -->

- **{role}:** {allowed}
- **{role}:** not {action} — {why}
- **Federal state:** {feature toggle | differences per federal state | n/a}

## Non-Functional

<!-- Only what is actually required; drop bullets without a requirement. -->

- **Privacy / retention:** {what is stored or sent to an LLM, how long}
- **A11y / usability:** {user need}
- **Performance:** {concrete expectation}

## Decisions

<!-- Business decisions only, carried to the spec unchanged. One line per question. -->

| #   | Question | Decision |
| --- | -------- | -------- |
| 1   |          |          |

## Related

- [{spec}](../{NN-category}/{NN}-{slug}.md)

## Specifier Handoff

<!-- Technical anchors found during feasibility checks. Paths/names, not prose.
     Unknown → "TBD — verify in /specify". Drop bullets that don't apply. -->

- **Specs / docs reviewed:** {path} — {aligns | supersedes AC x}
- **Data model:** {App DB | API DB}: {table.column}; migration {yes | no}
- **Module:** {packages/shared/src/{module} | apps/chat-bot/src/app/api/{…} | packages/ai-core/src/{…}}
- **Auth & permissions:** {requireAuth | shared chat invite code | admin role}; {verify* function}
- **Feature toggle:** {featureToggles.{name} | n/a}
- **Costs:** {usage tracking table | n/a}
- **UI & texts:** {components to reuse}; `de.json` keys {namespace}
- **Similar surfaces:** {path} — {match | asymmetry}
- **Files to reuse:** {paths}
- **Tests affected:** {paths}
