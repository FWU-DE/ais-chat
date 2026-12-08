---
name: delivery-build
description: Implement and verify one approved slice of an AIS.chat plan. Use for /build when a spec-driven change is ready for implementation.
---

# Build one slice

Read the [shared delivery rules](../../../specs/README.md#shared-rules).

- Select the next unblocked slice from the approved plan. Stop if the plan is missing or unapproved, or if the scope has changed.
- Make the smallest rollback-friendly change for that slice. If the user asked for new or updated tests, use red → green → refactor where practical. Otherwise run existing checks and report coverage gaps; do not write tests unasked.
- Run the slice's checks and repository quality gates. Record commands and outcomes under **Verification** in the spec. Check off the task only when verification passes; if a gate fails or cannot run, leave the task open and report the blocker. Stop after this slice.
