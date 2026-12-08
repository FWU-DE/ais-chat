---
name: delivery-workflow
description: Run one AIS.chat delivery phase at a time, from defining a feature to assessing merge readiness. Use when asked for the repository's spec, plan, build, test, review, or ship workflow.
---

# Delivery workflow

Follow `AGENTS.md` and the instructions for affected packages. Use any relevant repository skills. Run only the requested phase; recommend the next step rather than starting it.

Use the spec path or change named by the user, then the unambiguous target from the conversation. Ask if multiple targets fit. For a spec-driven change, keep requirements, plan, and verification in the same `specs/<slug>.md` file. For a small change without a spec, `/test`, `/review`, and `/ship` can use the stated intent and current diff. Review and ship must not modify files.

## Spec

- Clarify the goal, affected users, boundaries, and observable behavior. Ask about unresolved choices that would change the work. For a broad initiative, agree on a capability split before detailing the first change.
- In `specs/<slug>.md`, record the objective, scope and non-goals, acceptance criteria, and open questions. Reference existing repository conventions rather than repeating them. Keep requirements implementation-agnostic and give each criterion an ID for verification.
- Extend the active spec only for the same change; for a follow-up to shipped behavior, create a separate spec that links to the earlier one if available. Ask for approval before planning; do not implement.

## Plan

- Read the approved spec and relevant code. Invoking `/plan` for a spec already presented to the user counts as approval to proceed if no decisions block planning. Otherwise, ask for the missing spec or approval.
- Add a **Plan** section to that spec with an ordered task checklist. Use small, end-to-end slices; list dependencies, likely files or packages, the criteria each task covers, and how to verify it. Call out risks, unresolved decisions, and checkpoints where useful.
- Present the plan for approval. Do not edit application code or open tracker items.

## Build

- Use the approved plan; stop if it is missing or the scope has changed. A clear `/build` request for the presented plan is approval to implement the next unblocked slice, not the whole plan.
- Make the smallest rollback-friendly change for that slice. When the user has asked for new or updated tests, use red → green → refactor where practical. Otherwise run existing checks and report any coverage gaps; do not write tests unasked.
- Run the slice's checks and repository quality gates. Record commands and outcomes under **Verification** and check off the task only when its verification passes. If a gate fails or cannot run, keep the task open and report the blocker. Do not commit automatically.

## Test

- Map the acceptance criteria to checks. Run focused checks first, then required repository gates and relevant integration or browser checks. Record the exact commands, results, and any failures or checks not run, in **Verification** if there is a spec.
- By default, run existing checks only. If asked to add tests, show they fail for the expected reason before the fix when practical (reproduce → fix → re-run). If the change is already implemented and you cannot demonstrate the failing case, say so.
- When a check fails, reproduce it, isolate the cause, and report what needs to change. Do not silently fix production code, weaken assertions, or mark missing evidence as a pass.

## Review

- Identify the diff and base being reviewed. Include relevant uncommitted changes when reviewing local work, not just committed changes.
- Apply the repository `code-review` skill. Check correctness against the acceptance criteria, readability, architecture, security, and performance. Check whether the verification evidence covers the current diff and its important edge cases.
- Lead with findings in severity order (Critical, Required, Optional, Nit). Give a file and line, the impact, and a suggested fix. If nothing blocks, say so and note remaining verification gaps.

## Ship

- Give a **GO** or **NO-GO** recommendation for merging the current change, not a claim that it has shipped. Require evidence that the agreed scope is complete, the current diff meets its acceptance criteria, no blocking review findings remain, and the required CI and approvals are in place. Missing, failing, or stale required evidence means NO-GO; say what is needed.
- Check documentation and, when applicable, migration, rollout, rollback, and monitoring needs. Draft a concise PR description using `AGENTS.md` conventions. A draft PR can be prepared even when merge readiness is NO-GO.
- Do not commit, push, create or update a PR, merge, tag, or deploy without explicit authorization for that specific action. Never bypass branch protection. Retain the spec, including its plan and verification; no post-merge status-only PR is needed.
