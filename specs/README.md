# Delivery workflow

OpenCode discovers these skills automatically. Mention a skill with `@` (for example, `@spec Add a plain-text chat export`). In other agents that support [Agent Skills](https://agentskills.io/), invoke the skill by name. No plugin or download is required.

| Skill                                         | What it leaves you with                |
| --------------------------------------------- | -------------------------------------- |
| [`spec`](../.agents/skills/spec/SKILL.md)     | Scope and testable criteria to approve |
| [`plan`](../.agents/skills/plan/SKILL.md)     | Ordered, verifiable slices in the spec |
| [`build`](../.agents/skills/build/SKILL.md)   | One implemented and checked slice      |
| [`test`](../.agents/skills/test/SKILL.md)     | Test results and any coverage gaps     |
| [`review`](../.agents/skills/review/SKILL.md) | Findings and a review verdict          |
| [`ship`](../.agents/skills/ship/SKILL.md)     | Merge recommendation and draft PR text |

Start significant changes with `@spec`. Once the team approves the spec-only PR, pass the spec path to `@plan` (for example, `@plan specs/chat-export.md`). Repeat `@build` until the plan is complete.

Use the [template](templates/spec.md) as a starting point, or see the [worked example](examples/chat-export.md) for how acceptance criteria, tasks, and verification fit together. Save live specs directly under `specs/`; templates and examples are reference material.

## Shared rules

- Follow the repository's `AGENTS.md` and instructions for affected packages. Use relevant repository skills. Run only the requested delivery phase and recommend the next step rather than starting it.
- Use the spec path or change named by the user, then the unambiguous target from the conversation. Ask if multiple targets fit. For small fixes without a spec, test, review, and ship can use the stated intent and current diff.
- The spec-only PR is the team review gate: wait for the team's approval of the current spec before planning. Approving the draft in chat is not team approval or authorization to publish it. Get user approval of the plan before building. A clear request to build the plan already presented to the user counts as approval for one task if no decisions block it.
- Keep the requirements, ordered task checklist, and verification evidence together in `specs/<slug>.md`. Keep the file with the change. There is no separate status field or post-merge status-only PR: approvals, task checkboxes, and current test results are the handoff signals. Write concisely and update the evidence when the change invalidates it.
- The requirements describe behavior that stays true after the change ships. Delivery details, such as dependencies on other work, task order, PR split, or rollout, belong in the plan. While the spec is in review, list unresolved points in an extra `## Open questions` section after Decisions. Record each answer as a criterion, decision, or plan task, and remove the section before the spec PR merges.
- No phase authorizes commits, pushes, PR creation or edits, merges, tags, or deploys. Get explicit authorization for the specific action.
