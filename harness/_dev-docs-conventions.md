# Dev Docs Conventions

Rules for code comments and technical documentation. Complements [AGENTS.md](../AGENTS.md) and
[specs/README.md](../specs/README.md); applies to human and AI contributions.

## Core Principle: Code Documents Itself

Code is self-explanatory through descriptive names. Documentation is only needed where the
**why** and the context cannot be read from the code.

### Not documented

- **The what and how** — names and code show it.
- **The obvious** — no `// increment counter`.
- **Ticket references, authorship, history** — belong in commit messages and Git.
- **Commented-out code** — delete it.

### Documented

- **The why:** non-obvious decisions, workarounds, constraints — one short line.
- **Reusable functions and components:** a short TSDoc comment if the contract is not obvious.
- **Public API contracts:** Zod schemas and OpenAPI descriptions in `apps/api`.
- **Architecture and decisions:** in `docs/` and `docs/adrs/`, not in code.
- **Feature behaviour:** in the spec under `specs/`.

## Where Documentation Lives

| Content                                     | Location                                          |
| ------------------------------------------- | ------------------------------------------------- |
| Feature behaviour and acceptance criteria   | `specs/{NN-category}/{NN}-{slug}.md`              |
| Architecture, domain model, flows, glossary | `docs/` (see [docs/README.md](../docs/README.md)) |
| Cross-cutting patterns and best practices   | `docs/concepts/`                                  |
| Decisions with alternatives                 | `docs/adrs/`                                      |
| Setup and local development                 | `README.md`, `docs/concepts/local-env.md`         |

When an implemented feature changes entities, modules or core flows, update `docs/` in the same
change (see [docs/README.md](../docs/README.md#keeping-the-documentation-up-to-date)).

## Language & Tone

- English only; UI texts in the translation files.
- Technical, factual, present tense. No marketing or future promises.

## Commits

Commit and branch conventions are defined in [AGENTS.md](../AGENTS.md#git-conventions)
(`TD-{number}: Summary`).
