---
name: idea
description: 'Develop a rough feature idea into an idea doc through critical dialogue (stage 1 of spec-driven development). Use when the user brings a new feature idea or larger change, or says /idea.'
---

# /idea — Idea Development

## Read first

- `harness/_ideas.md` — dialogue rules, altitude, implicit scope (binding)
- `harness/_dor.md` § Stakeholder DoR — the gate to clear
- `harness/_writing-style.md` § Idea docs
- `specs/templates/_TEMPLATE.idea.md`
- Context: `docs/04-building-block-view.md`, `docs/05-domain-model.md`, `docs/09-glossary.md`, related specs in `specs/`

## Steps

1. Ask for the Jira ticket (`TD-{number}`) unless the user works without one.
2. Run the idea dialogue (understand → challenge → check feasibility → refine → conclude), max. ~3 questions per round, options with a recommendation for open points.
3. Check feasibility against docs, specs and code yourself; never ask the user about tables, columns or services.
4. Create/update `specs/idea-{slug}.md` from the template as results come in.
5. Fill `## Specifier Handoff` with anchors found in the code.
6. Verify every Stakeholder DoR box against the codebase.
7. When the user says "ready for /specify", set State to `Ready`.

Stop there. Do not start `/specify` or write code.
