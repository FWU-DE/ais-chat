---
name: delivery-ship
description: Assess whether an AIS.chat change is ready to merge and draft PR text without publishing. Use for /ship or when asked about merge readiness.
---

# Assess merge readiness

Read the [shared delivery rules](../../../specs/README.md#shared-rules). Assess readiness without editing files or bypassing branch protection.

- Give a **GO** or **NO-GO** recommendation for merging, not a claim that the change has shipped. Require evidence that the agreed scope is complete, the current diff meets its acceptance criteria, no blocking review findings remain, and required CI and approvals are in place. Missing, failing, or stale evidence means NO-GO; say what is needed.
- Check documentation and, when applicable, migration, rollout, rollback, and monitoring needs. Draft a concise PR description using `AGENTS.md` conventions, even if the recommendation is NO-GO.
