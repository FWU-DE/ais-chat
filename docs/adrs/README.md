# 8. Architecture Decision Records

Each ADR documents one architecture decision with its context and consequences. Write an ADR when a decision affects several modules or is hard to reverse and alternatives were considered, e.g. a new external service, library or storage. ADRs are not changed once decided; if a decision is revised, a new ADR is created and the old one is marked as superseded.

Name new ADRs `adr-NNN-<slug>.md` with the next free number and add them to the table.

| ADR                                         | Title                                | Date       | Status     |
| ------------------------------------------- | ------------------------------------ | ---------- | ---------- |
| [ADR-001](adr-001-rag.md)                   | Retrieval-Augmented Generation (RAG) | 2025-05-13 | Accepted   |
| [ADR-002](adr-002-budgets-and-reporting.md) | Budgets and Cost Reporting           | 2025-02-03 | Accepted   |
| [ADR-003](adr-003-managed-database.md)      | Managed Database                     | 2025-07-14 | Accepted   |
| [ADR-004](adr-004-repository-structure.md)  | Repository Structure                 | 2025-07-24 | Superseded |
| [ADR-005](adr-005-load-testing.md)          | Load Testing with k6                 | 2025-08-05 | Accepted   |
| [ADR-006](adr-006-query-caching.md)         | Database Query Caching               | 2025-12-19 | Accepted   |
| [ADR-007](adr-007-document-extraction.md)   | Document Extraction Service          | 2026-06-30 | Accepted   |
| [ADR-008](adr-008-ai-gateway.md)            | AI Provider Gateway                  | 2026-07-06 | Accepted   |
| [ADR-009](adr-009-speech-audio-format.md)   | Audio Format for Speech Streaming    | 2026-10-30 | Accepted   |
| [ADR-010](adr-010-scheduled-tasks.md)       | Scheduled Tasks                      | 2026-11-06 | Accepted   |

## Template

```markdown
# ADR-NNN: Title

- **Date:** YYYY-MM-DD
- **Status:** Proposed | Accepted | Superseded by ADR-NNN

## Context

## Decision

## Consequences
```
