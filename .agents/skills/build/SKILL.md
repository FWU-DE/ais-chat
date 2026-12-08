---
name: build
description: Implement and verify one approved slice of an AIS.chat plan. Use when a spec-driven change is ready for implementation.
---

# Build — Implement one planned task

## Read first

- The [shared rules](../../../specs/README.md#shared-rules), the approved spec and plan, and any existing verification notes.
- [Repository instructions](../../../AGENTS.md), instructions for the affected packages, and code the task will change or reuse.

## Steps

1. Pick the next unchecked task whose dependencies are complete. If no approved plan exists or the task no longer fits the spec, stop and ask. If nothing remains unchecked, report that and suggest `@test`.
2. Confirm the task's criteria and verification steps before editing. Keep the change within that task. If the spec proves wrong or incomplete, explain the discrepancy and get agreement before changing behavior.
3. Make the smallest change that meets the criteria. If the user requested tests, observe the expected failure first where practical, then implement the fix and re-run the test. Otherwise run existing checks and call out gaps. Update docs when the task calls for it.
4. Run the task's checks, starting with the affected package or behavior. Run the quality gates in `AGENTS.md` and check exit codes. Record the commands or manual steps, results, and any checks that could not run under **Verification**.
5. Check off the task only when its required verification passes. If a check fails or is blocked, leave the task open and state what needs to happen next.

## Handoff

Report the task ID, what changed, and what passed or is still blocked. Stop after one task; do not start the next one or commit automatically.
