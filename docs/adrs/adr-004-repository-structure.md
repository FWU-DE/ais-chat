# ADR-004: Repository Structure

- **Date:** 2025-07-24
- **Status:** Superseded – the API, chatbot and admin app are now maintained in one monorepo.

## Context

The API and the chatbot were maintained in separate repositories. Merging them into a monorepo was discussed.

| Advantages of a monorepo                                     | Disadvantages of a monorepo                                 |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| One codebase; shared code and types instead of duplication   | Higher entry barrier for those who only want to use the API |
| Consistent dependency versions, tooling and processes        | Longer build times                                          |
| Changes across modules (e.g. API changes) in a single change |                                                             |

## Decision

The repositories initially stayed separate, as federal states should be able to integrate only the API or the complete package. The admin app became part of the chatbot repository.

## Consequences

The decision was later revised: all applications are now maintained in one Turborepo monorepo (see the [building block view](../04-building-block-view.md)). The API can still be deployed on its own.
