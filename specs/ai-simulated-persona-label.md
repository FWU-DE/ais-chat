# TD-1422: Visible label for AI-simulated persons

## Objective

Teachers create assistants, dialogue partners and learning scenarios that simulate historical persons or contemporary witnesses („Historische Persönlichkeiten & Zeitzeugen“). Students talk to these simulations in shared chats, where the risk of anthropomorphising the AI is highest. Operators want these simulations to stay recognisable as AI even when the conversation is immersive, so that historical persons can be allowed in the community again.

Current behavior: the chat shows only the name (and, in shared chats, the avatar) of the simulated person, with no hint that an AI speaks. The filter attribute „Historische Persönlichkeiten & Zeitzeugen“ has no effect on the chat. The community sharing dialog asks the author to confirm „Die Vorlage ist nicht nach historischen oder realen Personen benannt.“, which rules out historical persons in the community.

## Scope

- In scope:
  - A „KI-simuliert“ label below the name in the chat header of assistants, dialogue partners and learning scenarios that have the category „Historische Persönlichkeiten & Zeitzeugen“.
  - An AI badge on the avatar next to each answer, where the chat shows an avatar next to answers.
  - A helper text below the category option in the filter attributes of the edit view.
  - Renaming the community sharing checkbox so that historical persons may be shared in the community again.
- Out of scope:
  - The label in the edit view itself (preview, form) — the main risk is the shared chat with students.
  - Templates without the category, even if they simulate a person. The category set by the author is the only trigger.
  - Filling in filter attributes automatically with AI.
  - Showing an avatar where none is shown today (answers in learning-scenario chats, header of normal chats), and a placeholder avatar for templates without an image.
  - The conversation download (DOCX) and copied answers.
  - The known bug that the assistant title only appears in the header once the conversation has loaded.
  - Overview lists, cards and the community review in the admin app.

## Acceptance criteria

### Chat header

- AC-1: Given a dialogue partner with the category „Historische Persönlichkeiten & Zeitzeugen“, its chat header shows „KI-simuliert“ below the name.
- AC-2: Given a learning scenario with the category „Historische Persönlichkeiten & Zeitzeugen“, its chat header shows „KI-simuliert“ below the name.
- AC-3: Given an assistant with the category „Historische Persönlichkeiten & Zeitzeugen“, its chat header shows „KI-simuliert“ below the name.
- AC-4: AC-1 to AC-3 hold in the author's own chat and in the shared chat with students. (See open question 1.)
- AC-5: Given an assistant, dialogue partner or learning scenario without that category, the chat header shows no „KI-simuliert“ label.
- AC-6: On small screens, where a long name is truncated, the chat header still shows „KI-simuliert“ in full below the truncated name.
- AC-7: Given the author removes the category and saves, a chat opened afterwards shows no „KI-simuliert“ label. Given the author adds the category and saves, a chat opened afterwards shows the label.

### Avatar badge

- AC-8: Given a dialogue partner with the category and an avatar image, each AI answer in its chat shows the avatar with an AI badge.
- AC-9: Given an assistant with the category and an avatar image, each AI answer in its chat shows the avatar with an AI badge.
- AC-10: Given a learning scenario with the category, the AI answers in its shared chat show no avatar, as today; only the header shows the label (AC-2).
- AC-11: Given an assistant, dialogue partner or learning scenario with the category and no avatar image, the chat shows no AI badge; only the header shows the label.
- AC-12: Given an assistant, dialogue partner or learning scenario without the category, the avatar shows no AI badge.
- AC-13: A screen reader announces the AI badge as „KI-simuliert“; the „KI-simuliert“ label in the header is readable text, not an image.

### Edit view

- AC-14: In the filter attributes of the edit view of assistants, dialogue partners and learning scenarios, the category dropdown shows the helper text „(KI-Kennzeichnung im geteilten Chat)“ below the option „Historische Persönlichkeiten & Zeitzeugen“.
- AC-15: The filter in the overview pages (Assistenten, Dialogpartner, Lernszenarien) shows no helper text below the option.
- AC-16: The edit view shows no „KI-simuliert“ label and no AI badge, whatever the category.

### Community sharing

- AC-17: In the community sharing confirmation dialog, the checkbox under „Ethik und Persönlichkeitsrecht“ reads „Die Vorlage ist nicht nach realen Personen benannt.“ instead of „Die Vorlage ist nicht nach historischen oder realen Personen benannt.“
- AC-18: Submitting the community sharing still requires every checkbox to be checked, including the renamed one.

## Requirements and impact

- **Non-functional requirements:** Accessibility: see AC-13; the label meets the contrast of secondary text in the header. Translations: „KI-simuliert“ and the helper text exist in every supported language of the chat-bot (`de`, `en`, `fr`, `it`, `ar`, `ru`). No performance or retention requirements.
- **Data model:** Not applicable. The label is derived from the existing category `historical-figures` in the filter attributes of `character`, `learning_scenario` and `assistant` (App DB). No new column, no migration.
- **Interfaces and errors:** Chat header and answer avatars in the own chat (`/assistants/d/…`, `/characters/d/…`, `/learning-scenarios/d/…`) and in the shared chat (`/ua/characters/…`, `/ua/learning-scenarios/…`); category dropdown in the edit view; community sharing confirmation dialog. No new error cases: if the filter attributes can't be read, the chat behaves like a template without the category.
- **Access control:** Not applicable. Everyone who can open the chat sees the label; no new permissions.
- **Side effects:** None. No change to prompts, the LLM request, usage or cost.
- **Other criteria:**
  - Assistants have no shared chat, so for them only the own chat applies.
  - The label follows the category of the template the chat is based on, including global, school-shared, community and copied templates.
  - Federal-state settings don't change the behavior.
- **Tests:** Header label with and without the category for each of the three entity types, own and shared chat; AI badge with and without avatar image; no badge on learning-scenario answers; small-screen layout; helper text only in the edit view; renamed checkbox and that submitting still requires it.
- **Documentation impact:** None for concept docs. The community guidelines that mention historical persons (outside this repo) may need an update by the editorial team.

## Decisions

- The category „Historische Persönlichkeiten & Zeitzeugen“ is the only trigger; there is no separate switch. (Figma, review 30.09.26)
- The label text is „KI-simuliert“ and sits below the name, also on small screens, so it is never truncated with long names. (Figma)
- The label is shown in the header in addition to the avatar badge, because the badge only refers to the image. (Almut, 30.09.26)
- Learning-scenario answers keep having no avatar; only the header shows the label. (Elena & Simon, 28.09.26)
- The edit view gets no label to save effort; the greatest risk is the shared chat with students. (Figma)
- The community checkbox no longer excludes historical persons; real (living) persons stay excluded. (Figma; comment Elisabeth Helm)
- This replaces the Jira description's „im Chat und in der Edit-Ansicht“ and „AI-Symbol neben dem Namen“: the edit view is out of scope and the AI symbol sits on the answer avatar, the header uses the text label.

## Open questions

1. **Own chat or shared chat only?** The helper text says „KI-Kennzeichnung im geteilten Chat“, but the Figma assistant screen (which has no shared chat) shows the label in the author's own chat.
   - A (recommended): label in own and shared chats (as in AC-4); change the helper text to „(KI-Kennzeichnung im Chat)“. Consistent, and teachers see what students see.
   - B: shared chat only; drop AC-3, AC-9 and the assistant part of AC-14. Matches the helper text, but the assistant design would be unused.
2. **Round avatars and header avatar.** Figma suggests switching avatars to round and showing the avatar in the header of the own chat „if it is not much effort“.
   - A (recommended): out of scope here, separate design story. Keeps this story to the labelling.
   - B: include it here.
3. **Placeholder avatar without image.** A Figma note proposes the standard placeholder image for templates without avatar, the „Neues Design“ screen without avatar shows none.
   - A (recommended): no placeholder (AC-11), keep the current behavior.
   - B: show the placeholder with AI badge for templates with the category.
4. **Download and copy.** Should the DOCX download or copied answers also mark the conversation as AI-simulated? Recommendation: out of scope (as listed), unless compliance requires it.
