---
name: delivery-review
description: Review an AIS.chat change and its verification evidence. Use for /review or when asked for findings and a review verdict.
---

# Review the change

Read the [shared delivery rules](../../../specs/README.md#shared-rules). Review without editing files.

- Identify the diff and base being reviewed. When reviewing local work, include relevant uncommitted changes, not just committed changes.
- Load the repository's `code-review` skill for AIS.chat-specific checks. Review correctness against the acceptance criteria, readability, architecture, security, and performance. Check that the verification evidence covers the current diff and important edge cases.
- Lead with findings in severity order (Critical, Required, Optional, Nit). Give a file and line, the impact, and a suggested fix. If nothing blocks, say so and note any remaining verification gaps.
