# Spec-Driven Development

Every non-trivial feature is specified, planned and broken into tasks **before** implementation.
This keeps humans and AI assistants aligned on scope, data model and acceptance criteria. Small
bug fixes and chores do not need the full pipeline — use judgement.

## Workflow

```mermaid
flowchart LR
    idea["/idea<br/>idea-{slug}.md"] --> specify["/specify<br/>{NN}-{slug}.md"]
    specify --> plan["/plan<br/>plan-{slug}.md"]
    plan --> tasks["/tasks<br/>tasks-{slug}.md"]
    tasks --> implement["/implement<br/>code, tests, docs"]
```

| Stage        | Output                                                  | Content                                           | Rules                                                                                 |
| ------------ | ------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `/idea`      | `specs/idea-{slug}.md`                                  | What & why — rough, no code                       | [\_ideas.md](../harness/_ideas.md), Stakeholder DoR in [\_dor.md](../harness/_dor.md) |
| `/specify`   | `specs/{NN-category}/{NN}-{slug}.md`                    | Formal, testable spec — no code                   | [\_requirements.md](../harness/_requirements.md), Specifier DoR                       |
| `/plan`      | `specs/plan-{slug}.md`                                  | How — modules, data model, migrations, interfaces | [building block view](../docs/04-building-block-view.md)                              |
| `/tasks`     | `specs/tasks-{slug}.md`                                 | Ordered, checkable implementation steps           | —                                                                                     |
| `/implement` | Code changes, tasks checked off, tests and docs updated | —                                                 | [\_code.md](../harness/_code.md), [\_styling.md](../harness/_styling.md)              |

Each stage is an agent skill in `.agents/skills/{stage}/SKILL.md`. Run them in order. Each stage
ends with the user's confirmation; no stage auto-transitions into the next.

`/idea` and `/specify` are different hats (business vs. verification), which may be worn by the
same person (see [\_ideas.md](../harness/_ideas.md#roles)). `/specify` evolves the idea doc in place
into the spec, preserving every acceptance criterion and the `## Decisions` table.

## Harness

| File                                                             | Content                                             |
| ---------------------------------------------------------------- | --------------------------------------------------- |
| [\_writing-style.md](../harness/_writing-style.md)               | Binding writing style for idea docs and specs       |
| [\_ideas.md](../harness/_ideas.md)                               | Idea dialogue, roles, implicit scope                |
| [\_dor.md](../harness/_dor.md)                                   | Definition of Ready for `/idea` and `/specify`      |
| [\_requirements.md](../harness/_requirements.md)                 | Acceptance criteria, cross-cutting concerns, INVEST |
| [\_code.md](../harness/_code.md)                                 | Design principles and testing conventions           |
| [\_styling.md](../harness/_styling.md)                           | Tailwind, shadcn/ui, theme and accessibility        |
| [\_dev-docs-conventions.md](../harness/_dev-docs-conventions.md) | Code comments and where documentation lives         |

Background knowledge for all stages: [docs/README.md](../docs/README.md), in particular the
[domain model](../docs/05-domain-model.md) and the [glossary](../docs/09-glossary.md).

## File Naming

Specs live in numbered category folders, one file per feature:

```
specs/{NN}-{category}/{NN}-{feature-slug}.md
```

Pick the category that matches the feature's domain and use the next free number in that folder.
Create a new category only for a genuinely new domain. Folder names and spec content are English.

- `{NN}-{feature-slug}.md` — the spec. Once implemented, relevant plan/task details are folded
  into it.
- `idea-{slug}.md`, `plan-{slug}.md`, `tasks-{slug}.md` — **transient** working documents, flat in
  `specs/`. `/specify` deletes the idea doc after promoting it; plan and tasks are deleted once the
  feature is implemented.

Templates in [templates/](templates/): `_TEMPLATE.idea.md`, `_TEMPLATE.spec.md`,
`_TEMPLATE.plan.md`, `_TEMPLATE.tasks.md`. [\_EXAMPLE.spec.md](templates/_EXAMPLE.spec.md) is a
worked exemplar at full section coverage.

## Categories

| Folder                           | Category                                                                   |
| -------------------------------- | -------------------------------------------------------------------------- |
| `01-chat/`                       | Chat, conversations, history, agent loop, model selection                  |
| `02-custom-chats/`               | Assistants, characters, learning scenarios                                 |
| `03-sharing-and-templates/`      | Shared chats via invite code, school/community sharing, official templates |
| `04-files-and-rag/`              | File upload, text extraction, weblinks, RAG                                |
| `05-ai-tools/`                   | Web search, calculator, speech, image generation, document generation      |
| `06-auth-and-access/`            | Login, sessions, roles, permissions, product access                        |
| `07-federal-states-and-budget/`  | Federal state configuration, feature toggles, budgets, vouchers            |
| `08-admin/`                      | Admin app                                                                  |
| `09-api/`                        | Public REST API (`apps/api`)                                               |
| `10-maintenance-and-operations/` | Scheduled tasks, cleanup, moderation, observability                        |
| `11-developer-experience/`       | Tooling, CI, local development                                             |

## Two Depth Levels

- **Full spec** — for features that go through the full pipeline. Includes `## Decisions` and
  `## Dependencies`.
- **Reference doc** — retrospective, code-grounded description of an existing feature
  (`Meta` / `User Story` / `Description` / `Acceptance Criteria` only). Read it as context when
  touching that area; upgrade it to a full spec via `/specify` when the feature changes materially.

## Spec Schema

```markdown
# {Feature Name}

## Meta

- **State:** Draft | Planned | In Progress | Implemented | Superseded
- **Category:** {category from the table above}
- **Ticket:** TD-{number}
- **Author:** {name}
- **Date:** {YYYY-MM-DD}
- **Updated:** {YYYY-MM-DD}

## User Story

As a **{role}**, I want **{capability}**, so that **{benefit}**.

## Description

2-4 sentences: what the feature does, who uses it, affected areas.

## Acceptance Criteria

### {Group}

- FR-01: …
```

## State Values

| State           | Meaning                                                                |
| --------------- | ---------------------------------------------------------------------- |
| **Idea**        | Idea doc from `/idea` (`specs/idea-{slug}.md`); promoted by `/specify` |
| **Ready**       | Idea doc passed the Stakeholder DoR                                    |
| **Draft**       | Spec being written or discussed                                        |
| **Planned**     | Spec approved, plan/tasks not started                                  |
| **In Progress** | Implementation underway                                                |
| **Implemented** | Merged, tests green, docs updated                                      |
| **Superseded**  | Replaced by a newer spec (link to it)                                  |

## Rules for AI Assistants

- Never skip straight to code for a new feature — produce or read the spec first.
- When a spec exists for the area being touched, **read it before editing code** and update it if
  behaviour changes. Specs must stay truthful.
- Respect all conventions in [AGENTS.md](../AGENTS.md).
- Keep `## Description` implementation-agnostic; implementation details belong in the plan.
- Write terse — [\_writing-style.md](../harness/_writing-style.md) is binding.
- All spec content is English.
