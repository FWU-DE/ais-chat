---
name: tasks
description: 'Break an implementation plan into an ordered, checkable task list (stage 4 of spec-driven development). Use when the user says /tasks or asks to split a plan into tasks.'
---

# /tasks — Task List

## Read first

- `specs/plan-{slug}.md` and its spec
- `specs/templates/_TEMPLATE.tasks.md`

## Steps

1. Order the tasks by dependency: data model → DB functions → tests and services → server actions/routes → UI and texts → admin → e2e → docs → wrap-up.
2. Keep each task small and independently verifiable; reference the files from the plan.
3. Put tests before the service implementation when the spec lists tests.
4. Always include the docs update and the quality gates.
5. Write `specs/tasks-{slug}.md`.

Stop there. Do not start `/implement`.
