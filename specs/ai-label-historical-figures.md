# TD-1422: AI label for historical figures

## Objective

Teachers and students chat with assistants, characters and learning scenarios that simulate real persons, for example historical figures or contemporary witnesses. Today nothing in the UI shows that such a person is simulated by AI. This matters most when the avatar is a real photo. A custom chat with the category "Historische Persönlichkeiten & Zeitzeugen" (`historical-figures`) should carry a visible AI label wherever its avatar image or its name in the chat header is shown. Authors should already see in the category dropdown that this category adds the label.

## Scope

- In scope:
  - Assistants, characters and learning scenarios whose saved categories include `historical-figures`.
  - An "AI" badge on the avatar image in the overview lists, the read-only view, the edit view, the chat start screen and the chat messages. The avatar image in the chat header has no badge, because the header shows the "KI-SIMULIERT" text label.
  - A "KI-SIMULIERT" text label beneath the name in the chat header (logged-in chat and shared chat).
  - An optional description per option in the shared multi-select dropdown (`MultipleSelectDropdown` in `packages/ui`), shown beneath the option text, used for the `historical-figures` category.
- Out of scope:
  - Labels for other categories, or labels based on anything other than the saved category.
  - Labels in conversation downloads/exports, the sidebar, page titles and the admin app.
  - Changes to how the LLM behaves or to the system prompt.
  - Descriptions for options in other dropdowns (the component supports them, but only the `historical-figures` option gets one).

## Acceptance criteria

The **AI badge** is a small, dark, round badge with the white text "AI" that overlaps the bottom-right corner of the avatar image. The **AI text label** is the text "KI-SIMULIERT" in small, muted, uppercase letters directly beneath the name. An **AI-labeled custom chat** is an assistant, character or learning scenario whose saved categories include `historical-figures`. The edit view is the exception: it uses the categories currently selected in the form (AC-8, AC-22, AC-23).

Avatar badge:

- AC-1: Given an AI-labeled custom chat with an avatar image, when the user opens the overview list of its type (assistants, characters or learning scenarios), its card shows the AI badge on the avatar image.
- AC-2: Given an AI-labeled custom chat with an avatar image, when the user opens its read-only view, the avatar image shows the AI badge.
- AC-3: Given an AI-labeled custom chat with an avatar image, when the user opens a new logged-in chat with it, the avatar image on the start screen shows the AI badge.
- AC-4: Given an AI-labeled custom chat with an avatar image, when the logged-in chat shows a response message, the avatar image next to the message shows the AI badge.
- AC-5: Given an AI-labeled character or learning scenario with an avatar image, when a student opens the shared chat, the avatar image on the start screen shows the AI badge.
- AC-6: Given an AI-labeled character or learning scenario with an avatar image, when the shared chat shows a response message, the avatar image next to the message shows the AI badge.
- AC-7: Given an AI-labeled character or learning scenario with an avatar image, when the dialog has started in the shared chat, the avatar image in the header does not show the AI badge, and the AI text label is shown beneath the name.
- AC-8: Given an AI-labeled custom chat with an avatar image, when the author opens its edit view, the avatar image shows the AI badge.
- AC-9: Given an AI-labeled custom chat without an avatar image, when any of the views in AC-1 to AC-6 or AC-8 is shown, no AI badge is shown and the placeholder icon (or no image) stays as today.

Edit view:

- AC-22: Given the edit view of a custom chat with an avatar image, when the author selects or deselects `historical-figures` in the category dropdown, the AI badge appears or disappears on the avatar image right away, without waiting for the autosave to finish.
- AC-23: Given the edit view with `historical-figures` selected, when the author uploads a new avatar image, the new avatar image shows the AI badge.

Header text label:

- AC-10: Given an AI-labeled custom chat, when the logged-in chat shows its name in the header (desktop and mobile layout), the AI text label is shown beneath the name.
- AC-11: Given an AI-labeled character or learning scenario, when the shared chat shows its name in the header, the AI text label is shown beneath the name.
- AC-12: Given an AI-labeled custom chat without an avatar image, when the chat shows its name in the header, the AI text label is shown beneath the name.

Not labeled:

- AC-13: Given a custom chat whose saved categories do not include `historical-figures`, when any of the views in AC-1 to AC-7, AC-10 or AC-11 is shown, neither the AI badge nor the AI text label is shown.
- AC-14: Given an author adds or removes `historical-figures` in the edit view and saves, when the views in AC-1 to AC-7, AC-10 or AC-11 are opened afterwards, they show or omit the AI badge and AI text label according to the saved categories.

Shared chat languages:

- AC-15: Given an AI-labeled character or learning scenario whose shared chat is shown in a language other than German, when the badge is shown, its text is "AI".
- AC-16: Given an AI-labeled character or learning scenario whose shared chat is shown in a language other than German, when the header shows the name, the AI text label is shown in that language (e.g. English "AI-SIMULATED").

Dropdown description:

- AC-17: Given a dropdown option that has a description, when the dropdown is open, the description is shown on its own line in smaller, muted text beneath the option text and is left-aligned with the option text, not with the checkbox.
- AC-18: Given a dropdown option that has no description, when the dropdown is open, the option looks as it does today.
- AC-19: Given the category dropdown in the edit view or in the overview filter, when it is open, the option "Historische Persönlichkeiten & Zeitzeugen" shows the description "(KI-Kennzeichnung in Chat und Übersicht)".
- AC-20: Given an option with a description, when a screen-reader user focuses the option, the description is announced along with the option text.
- AC-21: Given an option with a description is the only selected value, when the dropdown is closed, the trigger shows only the option text, without the description.

## Requirements and impact

- **Non-functional requirements:**
  - Accessibility: the AI badge is exposed to assistive technology (for example as part of the avatar's alternative text or an accessible label meaning "AI-simulated"). It must not be announced twice when the AI text label is already next to it. The badge and text label meet WCAG AA contrast in the federal-state themes. See AC-20 for the dropdown.
  - Responsiveness: the badge stays readable on the smallest avatar (chat message avatar), and the header label does not break the mobile header layout.
  - No measurable performance impact; the label uses data that is already loaded or loaded together with the entity.
- **Data model:** No new data. The label is derived from the existing `filter_attributes.categories` JSON on `assistant`, `character` and `learning_scenario` (App DB). No migration.
- **Interfaces and errors:** Affected screens: overview lists (`EntityCard`), read-only views (`CustomChatAvatarImage`), edit views (`CustomChatImageUpload`), logged-in chat (`ChatHeaderBar`, `InitialChatContentDisplay`, `AssistantIcon`), shared chat (`SharedChatHeader`, `InitialChatContentDisplay`, `AssistantIcon`), and `MultipleSelectDropdown` in `packages/ui` (used in chat-bot and admin). The new description field is optional, so existing callers keep working unchanged. The shared-chat client DTO must provide enough information to decide on the label without exposing other private entity fields. No new error cases: if the categories cannot be read, no label is shown.
- **Access control:** Not applicable; the label follows the visibility of the entity and does not change who can see it.
- **Side effects:** None.
- **Other criteria:**
  - Logged-in vs. shared chat: assistants only have logged-in chats; characters and learning scenarios have both (AC-3 to AC-7, AC-10, AC-11).
  - Translations: "KI-SIMULIERT" and the dropdown description go to `de.json`. Because the header label is shown in shared chats, it is also added to the other shared-chat language files (`en`, `fr`, `it`, `ru`, `ar`). The badge text "AI" is the same in every language (AC-15). The dropdown description is German only.
  - Federal-state settings: the label is always on; there is no feature toggle.
- **Tests:** Unit tests for the "is AI-labeled" rule (category included, not included, filter missing), the badge component (shown only when labeled and an image exists, accessible text), the client DTOs (only a boolean is exposed, never the categories), and the text-label translation in every shared-chat language. No new e2e test: an existing character e2e test is extended to cover the dropdown description, the edit view, the overview card and the shared chat, including the negative case before the category is selected.
- **Documentation impact:** None required. Optionally mention the AI label for `historical-figures` in `docs/09-glossary.md` (Character entry); decide during planning.

## Decisions

- The label shows in all listed views, not only in shared chats. The dropdown description is reworded from "(KI-Kennzeichnung im geteilten Chat)" to "(KI-Kennzeichnung in Chat und Übersicht)" so it matches.
- The badge text is "AI" in every language. The header text label is "KI-SIMULIERT" in German and translated in the shared-chat languages.
- The chat start screen shows only the badge on the large avatar, not the text label. "Name in the header" means the chat header bar (logged-in and shared).
- The header text label also shows without an avatar image. The badge only shows when an avatar image exists.
- Rule: every avatar image of an AI-labeled custom chat gets the badge, including the edit view (AC-8).
- Exception: the avatar image in the chat header never gets the badge, because the "KI-SIMULIERT" text label next to it already marks the chat as AI-simulated (AC-7).
- All views except the edit view use the saved categories. The edit view follows the categories currently selected in the form, so authors see the effect right away (AC-22). Changing a category starts the autosave immediately, so the selection and the saved categories only differ briefly, or when saving fails. The edit view is therefore excluded from AC-13.
- Applies to assistants, characters and learning scenarios alike.
- A new assistant chat shows no name in its header, so it gets no AI text label there (AC-10 does not apply). Adding the name to that header is out of scope.
