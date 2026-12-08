# Delivery workflow

Each OpenCode command has a dedicated project skill. The project `/review` replaces OpenCode's built-in `/review` in this checkout. In other agents that support [Agent Skills](https://agentskills.io/), invoke the corresponding skill by name. No upstream plugin or download is required.

| Command   | Skill                                                           | What it leaves you with                |
| --------- | --------------------------------------------------------------- | -------------------------------------- |
| `/spec`   | [`delivery-spec`](../.agents/skills/delivery-spec/SKILL.md)     | Scope and testable criteria to approve |
| `/plan`   | [`delivery-plan`](../.agents/skills/delivery-plan/SKILL.md)     | Ordered, verifiable slices in the spec |
| `/build`  | [`delivery-build`](../.agents/skills/delivery-build/SKILL.md)   | One implemented and checked slice      |
| `/test`   | [`delivery-test`](../.agents/skills/delivery-test/SKILL.md)     | Test results and any coverage gaps     |
| `/review` | [`delivery-review`](../.agents/skills/delivery-review/SKILL.md) | Findings and a review verdict          |
| `/ship`   | [`delivery-ship`](../.agents/skills/delivery-ship/SKILL.md)     | Merge recommendation and draft PR text |

Start significant changes with `/spec <goal>`, then pass the spec path to later phases (for example, `/plan specs/chat-export.md`). Repeat `/build` until the plan is complete.

Use the [template](templates/spec.md) as a starting point, or see the [worked example](examples/chat-export.md) for how acceptance criteria, tasks, and verification fit together. Save live specs directly under `specs/`; templates and examples are reference material.

## Shared rules

- Follow the repository's `AGENTS.md` and instructions for affected packages. Use relevant repository skills. Run only the requested delivery phase and recommend the next step rather than starting it.
- Use the spec path or change named by the user, then the unambiguous target from the conversation. Ask if multiple targets fit. For small fixes without a spec, test, review, and ship can use the stated intent and current diff.
- Get approval of the spec before planning and of the plan before building. A clear request to run plan or build on a spec or plan already presented to the user counts as approval for that phase if no decisions block it. Build approval covers one slice, not the whole plan.
- Keep the requirements, ordered task checklist, and verification evidence together in `specs/<slug>.md`. Keep the file with the change. There is no separate status field or post-merge status-only PR: approvals, task checkboxes, and current test results are the handoff signals. Write concisely and update the evidence when the change invalidates it.
- No phase authorizes commits, pushes, PR creation or edits, merges, tags, or deploys. Get explicit authorization for the specific action.
