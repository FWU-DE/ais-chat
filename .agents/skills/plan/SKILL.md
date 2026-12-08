---
name: plan
description: Turn an approved AIS.chat spec into an ordered checklist of verifiable slices. Use before implementing a spec-driven change.
---

# Plan — Map requirements to tasks

## Read first

- The [shared rules](../../../specs/README.md#shared-rules), the approved spec, and the [Plan section of the template](../../../specs/templates/spec.md#plan).
- The affected code, [repository structure](../../../docs/structure.md), and relevant [concept docs](../../../docs/concepts/README.md).

## Steps

1. Confirm that the team has approved the current spec in its spec-only PR and that no open question prevents planning. If approval is missing or unconfirmed, stop and ask. A request to run `@plan` is not a substitute for team approval.
2. Trace each acceptance criterion to the files or packages likely to change. Name existing services, components, or helpers to reuse. Identify which database, API or action, UI, translations, tests, or docs are affected where applicable.
3. Work out dependencies and risks. For a schema change, identify the correct database and consult `db-migration`. Call out compatibility or rollout concerns and decisions the user still needs to make.
4. Add a **Plan** section to the same spec. Order small, end-to-end tasks by dependency. Give each task an ID and checkbox, list what it touches and which criteria it covers, and specify a command or manual procedure to verify it.
5. Check that every criterion is covered. Include documentation updates when the change affects documented behavior. Identify existing checks to run and gaps that might require new tests; don't treat a plan as permission to write those tests.

## Handoff

Present the task order, risks, and any unresolved decisions for approval. Stop here; do not implement the tasks or open tracker items.
