---
name: review
description: Review an AIS.chat change and its verification evidence. Use when asked for findings and a review verdict.
---

# Review — Check the diff and the evidence

## Read first

- The [shared rules](../../../specs/README.md#shared-rules), the spec or stated intent, and any verification evidence.
- The repository's `code-review` skill for AIS.chat-specific checks.

## Steps

1. Identify the change and its base. For a local review, include relevant uncommitted files instead of looking only at commits.
2. Review the tests and verification evidence against the current diff. Check that the tests assert the intended behavior and that results still apply after subsequent edits.
3. Review the implementation from five perspectives:
   - **Correctness:** Does it meet the criteria, including negative paths and edge cases?
   - **Readability:** Are names, control flow, and boundaries easy to follow?
   - **Architecture:** Does the code belong in this layer? Does it reuse existing patterns where appropriate?
   - **Security and privacy:** Are access checks, input validation, and data handling correct?
   - **Performance:** Does it add unbounded work, unnecessary calls, or avoidable latency?
4. Report findings in severity order: **Critical**, **Required**, **Optional**, **Nit**. Give a file and line, explain the impact, and suggest a fix. Distinguish verified defects from missing evidence.

## Handoff

Say whether anything blocks review and list any remaining verification gaps. If there are no findings, say so plainly. Do not edit files, post comments, or start ship.
