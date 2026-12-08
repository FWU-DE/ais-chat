---
name: spec
description: Define the scope and acceptance criteria for a significant AIS.chat change before planning. Use when asked to write a feature spec.
---

# Spec — Define the change

## Read first

- The [shared rules](../../../specs/README.md#shared-rules) and [spec template](../../../specs/templates/spec.md).
- The related specs, relevant [concept docs](../../../docs/concepts/README.md), and code that defines the current behavior.

## Steps

1. Identify who needs the change, what happens today, and what should happen instead. Agree on what is in and out of scope. If the request combines several independent changes, agree on which to specify first.
2. Check assumptions against the code and existing specs. Use the terms the product already uses. If the request conflicts with an existing requirement, point out the conflict and ask the user to choose; don't silently drop or weaken the requirement.
3. Write one observable outcome per acceptance criterion. Give each criterion an ID (`AC-1`, `AC-2`, …), a starting condition or action, and a clear pass/fail outcome. For an error case, say what the user or caller sees.
4. Check which cross-cutting concerns apply: roles and permissions, private vs. shared chats, validation and error cases, federal-state settings, data retention, usage and cost, and UI accessibility and translations. Record the relevant requirements; leave implementation choices for the plan.
5. Draft `specs/<slug>.md` using the requirements sections of the template. Record decisions and unresolved questions. Update an active spec only for the same change; for a follow-up to shipped behavior, write a new spec and link to the earlier one if available.

## Handoff

Present the spec and call out questions that block planning. Ask for approval. Stop here; do not write a plan or change application code.
