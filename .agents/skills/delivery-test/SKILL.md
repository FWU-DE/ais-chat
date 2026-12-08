---
name: delivery-test
description: Verify an AIS.chat change against its acceptance criteria and report failures or coverage gaps. Use for /test or when asked to verify a change.
---

# Verify the change

Read the [shared delivery rules](../../../specs/README.md#shared-rules).

- Map the acceptance criteria to checks. Run focused checks first, then required repository gates and relevant integration or browser checks. Report exact commands, results, and checks not run. If there is a spec, record the evidence under **Verification**.
- Run existing checks by default. If asked to add tests, show that they fail for the expected reason before the fix when practical. If the change is already implemented and you cannot demonstrate the failing case, say so.
- If a check fails, reproduce it, isolate the cause, and report what needs to change. Do not silently fix production code, weaken assertions, or mark missing evidence as a pass.
