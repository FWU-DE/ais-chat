# Documentation

Architecture and development documentation of AIS.chat for developers and AI agents. It follows the [arc42](https://arc42.org/overview/) template, adapted where appropriate. Setup and local development are described in the [README](../README.md), coding conventions in [AGENTS.md](../AGENTS.md).

## Getting Started

New to the project? Read in this order:

1. [Introduction and Goals](01-introduction-and-goals.md) – what AIS.chat is and its main features
2. [Context and Scope](03-context-and-scope.md) – users and neighbouring systems
3. [Building Block View](04-building-block-view.md) – apps, packages and modules, and where code belongs
4. [Domain Model](05-domain-model.md) – entities and databases
5. [Glossary](09-glossary.md) – domain terms and their names in code and UI

## Contents

| Chapter                                                   | Content                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------- |
| [1. Introduction and Goals](01-introduction-and-goals.md) | Purpose, features, quality goals                              |
| [2. Constraints](02-constraints.md)                       | Technical and organizational constraints                      |
| [3. Context and Scope](03-context-and-scope.md)           | System context, users, neighbouring systems                   |
| [4. Building Block View](04-building-block-view.md)       | Apps, packages, dependencies, functional modules              |
| [5. Domain Model](05-domain-model.md)                     | Entities, relations, the two databases                        |
| [6. Runtime View](06-runtime-view.md)                     | Login, chat, shared chat, RAG flows                           |
| [7. Concepts](concepts/README.md)                         | Cross-cutting concepts and best practices, one file per topic |
| [8. Architecture Decisions](adrs/README.md)               | ADRs, one file per decision                                   |
| [9. Glossary](09-glossary.md)                             | Domain terms                                                  |

## Keeping the Documentation Up to Date

The documentation describes the current state of the code and is updated in the same pull request as the code change:

- New or changed entity → [Domain Model](05-domain-model.md) and [Glossary](09-glossary.md)
- New module, app, package or external service → [Building Block View](04-building-block-view.md) and [Context and Scope](03-context-and-scope.md)
- Changed core flow (login, chat, sharing, RAG) → [Runtime View](06-runtime-view.md)
- New cross-cutting pattern or best practice → a file in [concepts/](concepts/README.md)
- Architecture decision with alternatives → a new [ADR](adrs/README.md)

Guidelines:

- Write in English and keep it short. Describe the why and the structure, not what the code already shows.
- Reference code by path instead of copying it.
- Write diagrams in Mermaid (see [mermaid-diagrams.md](concepts/mermaid-diagrams.md)).
- Do not document deployment or infrastructure details; they are not part of this public repository.

The REST API reference is generated from the code (OpenAPI) and served by `apps/api` at `/docs`. Feature specs and the spec-driven workflow are described in [specs/README.md](../specs/README.md).
