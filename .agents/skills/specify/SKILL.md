---
name: specify
description: 'Turn a ready idea doc into a formal, testable spec (stage 2 of spec-driven development). Use when an idea doc is Ready and the user says /specify, or asks to write a spec for an existing feature.'
---

# /specify — Formal Spec

## Read first

- `harness/_requirements.md` — cross-cutting concerns, anchoring, INVEST (binding)
- `harness/_dor.md` § Specifier DoR — the gate to clear
- `harness/_writing-style.md` § Specs
- `specs/templates/_TEMPLATE.spec.md`, `specs/templates/_EXAMPLE.spec.md`
- `specs/idea-{slug}.md`
- Context: `docs/05-domain-model.md`, `docs/09-glossary.md`, `docs/concepts/README.md`

## Steps

1. Verify each anchor in `## Specifier Handoff` against the live code.
2. Formalize every rough AC 1:1 into atomic criteria — add only, never drop or weaken.
3. Fill the spec-only sections: Data Model, Interfaces, Access Control, Configuration, Side Effects, Error Cases, Behaviour Contract, Tests, Docs Impact.
4. Carry `## Decisions` over unchanged; append new decisions only after asking the user, flagged as new.
5. Surface conflicts with existing specs or code to the user — quote both, offer options.
6. Move the document to `specs/{NN-category}/{NN}-{slug}.md` (next free number), State `Draft`, and delete the idea doc.
7. Verify every Specifier DoR box.

For a **reference doc** of an existing feature (no idea doc): derive the criteria from the code, Meta/User Story/Description/Acceptance Criteria only, State `Implemented`.

Stop there. Do not start `/plan`.
