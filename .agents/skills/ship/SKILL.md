---
name: ship
description: Assess whether an AIS.chat change is ready to merge and draft PR text without publishing. Use when asked about merge readiness.
---

# Ship — Assess readiness and draft the PR

## Read first

- The [shared rules](../../../specs/README.md#shared-rules) and the [PR conventions](../../../AGENTS.md#pull-requests).
- The final diff, the spec or stated intent, verification results, and review findings. Use available CI and approval evidence; don't assume checks or approvals you can't see.

## Steps

1. Check that the agreed scope is complete and each criterion has evidence for the current diff. Identify missing, failing, or stale checks and any unresolved blocking review findings. The spec has no `Open questions` section left.
2. Check that required CI and approvals are in place. If the change affects a migration, release flag, or runtime behavior, confirm the migration or rollout steps, how to verify the rollout, and how to roll back. Check that affected docs match the change.
3. Give a merge recommendation: **GO** only when the required evidence is current and all gates are clear; otherwise **NO-GO**. For each blocker, name the check, approval, or change needed to clear it. A draft PR can still be useful before the change is ready to merge.
4. Draft a title and 1–3 short paragraphs explaining what changed, why, and what was verified. Mention any relevant rollout notes or outstanding checks. Keep the spec, plan, and verification evidence with the change.

## Handoff

Return the recommendation and draft PR text, then stop. Do not edit files, publish the draft, merge, or deploy as part of this phase. Each of those actions requires separate, explicit authorization; never bypass branch protection.
