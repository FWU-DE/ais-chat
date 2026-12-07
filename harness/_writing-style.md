# Writing Style — idea docs & specs (binding)

Idea docs and specs are **working artifacts for the next pipeline stage, not reports.** Write the
shortest form that still carries the information forward exactly. Terse does not mean thin: every
AC, decision, anchor, exact status code, message string, identifier and test name stays. **Cut
words, never content.**

## Both stages

- **Bullets and tables, not prose.** No intro paragraphs, no section preambles, no closing
  summaries. Dialogue happens in chat; only its _results_ are written down.
- **Telegraphic phrasing.** Drop articles and filler verbs where meaning survives: "Teacher sees
  own characters only", not "A teacher should be able to see only their own characters." Keep
  every identifier, status code and exact message string.
- **One fact per line.** A line carrying two facts gets split; a line restating the one above gets
  deleted.
- **No duplication.** A fact lives in exactly one section. Reference it instead of repeating it.
- **Drop what doesn't apply.** Delete the section, don't fill it with "None". Same for the
  templates' `<!-- -->` hints and unused table rows. Never echo a template hint as content.
- **Placeholders use `{curly braces}`**, never angle brackets — `<explicit exclusion>` parses as an
  unclosed HTML tag.
- **No narration.** Don't document that a check ran, that an anchor was confirmed, that the DoR
  passed, or what changed this round. Record the finding, not the process.
- **Tables for anything with 2+ columns of structure** (access control, decisions, dependencies,
  before/after).
- **Use the glossary terms** ([docs/09-glossary.md](../docs/09-glossary.md)) — no synonyms.
- **English only.** UI texts are quoted in German as they appear in `de.json`.

## Idea docs

- **Behaviour bullets:** named role, trigger → outcome. No prose.
- **No filler.** Never write a bullet to prove a checklist item was considered. A concern that
  genuinely does not apply gets one bullet: `n/a — {reason}`.
- **Decisions are two cells:** question, answer. Rationale only where a future reader would
  otherwise reverse the decision — then one clause.
- **Specifier Handoff is a list of anchors**, not an analysis: paths, table/column names, service
  functions, feature toggles. `TBD — verify in /specify` when unknown.

## Specs

- **Criteria are lines, not paragraphs.** `FR-03: Share expired → message rejected, "Der Chat ist
abgelaufen"` beats three sentences saying the same thing.
- **`## Description` is the only prose** — 2-4 sentences. No restating the user story.
- **`### Tests` names the case, not the behaviour again** — the criterion already stated it.
- **No implementation narration.** `file:line` anchors are welcome as evidence; explaining how the
  code works is `/plan`'s job.
- **`### Other Criteria` always applies** — its checkboxes are never dropped.

Worked exemplar at full section coverage: [specs/templates/\_EXAMPLE.spec.md](../specs/templates/_EXAMPLE.spec.md).
