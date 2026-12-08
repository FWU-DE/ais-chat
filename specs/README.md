# Delivery workflow

Use these project commands in OpenCode. The project `/review` replaces OpenCode's built-in `/review` in this checkout. In other agents that support [Agent Skills](https://agentskills.io/), ask the [delivery-workflow skill](../.agents/skills/delivery-workflow/SKILL.md) to run a phase by name. No upstream plugin or download is required.

| Command   | What it leaves you with                |
| --------- | -------------------------------------- |
| `/spec`   | Scope and testable criteria to approve |
| `/plan`   | Ordered, verifiable slices in the spec |
| `/build`  | One implemented and checked slice      |
| `/test`   | Test results and any coverage gaps     |
| `/review` | Findings and a review verdict          |
| `/ship`   | Merge recommendation and draft PR text |

Start significant changes with `/spec <goal>`, then pass the spec path to later phases (for example, `/plan specs/chat-export.md`). Review the spec before planning and the plan before building. Repeat `/build` until the plan is complete. For a small fix without a spec, `/test`, `/review`, and `/ship` can use the change and its stated intent directly. Running one command does not start the next or authorize publishing anything.

Keep the spec, its ordered task checklist, and verification evidence together in `specs/<slug>.md`. Keep the file with the change rather than deleting work notes before checks pass or opening a follow-up PR just to mark a status. There is no separate status field: approval, task checkboxes, and current test results are the handoff signals. Write concisely and update the evidence when the change invalidates it.

## Upstream sources

The local skill adapts [Addy Osmani's Agent Skills][upstream] (MIT): [spec-driven development][spec], [planning and task breakdown][plan], [incremental implementation][build], [test-driven development][test] and [debugging and error recovery][debug], [code review and quality][review], and [shipping and launch][ship]. The upstream workflows are adapted to AIS.chat's testing and PR rules, not installed verbatim. See the [upstream license](../.agents/skills/delivery-workflow/LICENSE).

[upstream]: https://github.com/addyosmani/agent-skills/tree/57d90c8b288b6d87787e6451f24af6e095ef4488
[spec]: https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/spec-driven-development/SKILL.md
[plan]: https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/planning-and-task-breakdown/SKILL.md
[build]: https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/incremental-implementation/SKILL.md
[test]: https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/test-driven-development/SKILL.md
[debug]: https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/debugging-and-error-recovery/SKILL.md
[review]: https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/code-review-and-quality/SKILL.md
[ship]: https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/shipping-and-launch/SKILL.md
