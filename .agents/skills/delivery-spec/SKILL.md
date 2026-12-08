---
name: delivery-spec
description: Define the scope and acceptance criteria for a significant AIS.chat change before planning. Use for /spec or when asked to write a feature spec.
---

# Define the change

Read the [shared delivery rules](../../../specs/README.md#shared-rules).

- Clarify the goal, affected users, boundaries, and observable behavior. Ask about unresolved choices that would change the work. For a broad initiative, agree on a capability split before detailing the first change.
- Use the [spec template](../../../specs/templates/spec.md) to draft `specs/<slug>.md`. Write the requirements sections only; later phases add the plan and verification. Reference existing repository conventions rather than repeating them. Keep requirements implementation-agnostic and give each criterion an ID for verification.
- Extend the active spec only for the same change. For a follow-up to shipped behavior, create a separate spec and link to the earlier one if available. Present the spec for approval; do not plan or implement yet.
