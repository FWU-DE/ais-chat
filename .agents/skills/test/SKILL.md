---
name: test
description: Verify an AIS.chat change against its acceptance criteria and report failures or coverage gaps. Use when asked to verify a change.
---

# Test — Verify the change

## Read first

- The [shared rules](../../../specs/README.md#shared-rules), the acceptance criteria, and the current diff. For a small change without a spec, use the stated intent.
- The affected package's existing tests and the [repository quality gates](../../../AGENTS.md#quality-gates-always-run-after-changes). For browser behavior, consult `browser-testing` and the [E2E guide](../../../apps/chat-bot/e2e/README.md) as applicable.

## Steps

1. Map each criterion to an existing automated check or a repeatable manual check. Include changed error paths, permissions, and boundary cases, not just the happy path. Identify any criterion the current checks can't prove.
2. Run focused checks first, then the required quality gates and relevant integration or browser checks. For a manual check, write down the starting state, action, and observed result.
3. Add or change tests only if the user requests it. For a bug fix, show the regression test failing for the expected reason before the fix when practical. If the fix is already in place and a failing baseline was not verified, say so. Run any new tests against the current change.
4. If a check fails, reproduce it with the narrowest relevant command and report the failure. Distinguish a behavior failure from a setup issue or a timeout. Do not silently change production code, loosen an assertion, or report a blocked check as passing.
5. Record each result as **Passed**, **Failed**, or **Not run**, with the criterion ID and exact command or manual steps. For a spec-driven change, keep this evidence in **Verification** in the spec.

## Handoff

Summarize what the checks proved and what remains unverified. Stop here; do not start review or ship.
