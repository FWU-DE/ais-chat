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

## Plan

The spec was approved and merged in PR #1893.

Delivered as one PR (`feat/TD-1422-ai-label-historical-figures-implementation`), one commit per task.

- [x] T1 — Optional option description in the multi-select dropdown.
  - Depends on: None.
  - Touches: `packages/ui/src/components/multiple-select-dropdown.tsx` (optional `description` on an option, rendered beneath the label, linked with `aria-describedby`, not used for the trigger text); `apps/chat-bot/src/components/custom-chat/filter/custom-chat-filter-select-section.tsx` (description for `historical-figures`); `apps/chat-bot/messages/de.json`.
  - Covers: AC-17, AC-18, AC-19, AC-20, AC-21.
  - Verify: `pnpm --filter @ais-chat/ui check-types lint`. Manually open the category dropdown in the edit view and in the overview filter: the description shows beneath "Historische Persönlichkeiten & Zeitzeugen", aligned with the text. The other options and the admin dropdowns look unchanged. Select only this option and check that the trigger shows only the label. Check with a screen reader (or the accessibility tree) that the description is announced.
- [x] T2 — AI-label rule, badge and text label components.
  - Depends on: None.
  - Touches: new `apps/chat-bot/src/components/custom-chat/ai-label/` with the helper `isAiSimulated(categories)` (`ai-label.ts`), an avatar badge wrapper (positions "AI" over the bottom-right of any avatar, adds an accessible "KI-simuliert" text) and the "KI-SIMULIERT" text label; `apps/chat-bot/messages/*.json` (`de` plus `en`, `fr`, `it`, `ru`, `ar`). One key, `custom-chat.ai-label.ai-simulated`, is used for both the badge's screen-reader text and the text label. It is written "KI-simuliert" and shown uppercase with CSS, so screen readers don't spell it out letter by letter.
  - Covers: groundwork for AC-1 to AC-16, AC-22, AC-23; AC-15 (fixed "AI" text).
  - Tests: new `ai-label.test.ts` for `isAiSimulated` (category included, other categories only, empty list, filter group missing). New `ai-badge.test.tsx` (jsdom, same pattern as `clipboard-button.test.tsx`): the badge renders with the accessible text when labeled, and is absent when not labeled. A test that every locale in `SUPPORTED_LOCALES` has its own text-label key, because missing keys silently fall back to German.
  - Verify: `pnpm --filter ais-chat-app test -- ai-label ai-badge` and `pnpm --filter ais-chat-app check-types lint`.
- [x] T3 — Badge in the overview lists, read-only views and edit views.
  - Depends on: T2.
  - Touches: `apps/chat-bot/src/components/entity-overview/entity-card.tsx` and the three `*-overview.tsx` callers (pass the flag from `filterGroup`); `apps/chat-bot/src/components/custom-chat/custom-chat-avatar-image.tsx` and `assistant-view.tsx`, `character-view.tsx`, `learning-scenario-view.tsx`; `apps/chat-bot/src/components/custom-chat/custom-chat-image-upload.tsx` and the three `*-edit.tsx` (flag from the watched `categories` form value).
  - Covers: AC-1, AC-2, AC-8, AC-9, AC-13 (these views), AC-14 (these views), AC-22, AC-23.
  - Verify: Run `pnpm dev:chat-bot`. For an assistant, a character and a learning scenario with an avatar: select "Historische Persönlichkeiten & Zeitzeugen" in the edit view; the badge appears at once. Deselect it; the badge disappears. Upload a new avatar with the category selected; the new avatar shows the badge. With the category saved, check the overview card and the read-only view (as another user). Without an avatar image or without the category: no badge.
- [x] T4 — Logged-in chat: badge on the start screen and messages, text label in the header.
  - Depends on: T2.
  - Touches: `apps/chat-bot/src/components/chat/chat-client-dto.ts` (add a boolean `isAiSimulated`, not the categories) and `chat-client-dto.test.ts` (expect the flag, add a labeled source and assert that `filterGroup` is not projected); `chat.tsx`, `initial-content-display.tsx`, `assistant-icon.tsx`; `header-bar.tsx`, `apps/chat-bot/src/components/layout/default-page-layout.tsx`, `page-layout-selector.tsx` (flag in `headerConfig`); the chat pages under `apps/chat-bot/src/app/(authed)/(chat-bot)/{assistants,characters,learning-scenarios}/d/**/page.tsx`.
  - Covers: AC-3, AC-4, AC-10, AC-12, AC-13 (logged-in chat), AC-14 (logged-in chat).
  - Verify: `pnpm --filter ais-chat-app test -- chat-client-dto`. Manually start a new chat and reopen an existing chat with an AI-labeled character, learning scenario and assistant. Check the start-screen badge, the badge next to responses, and "KI-SIMULIERT" beneath the header name on desktop and below `sm`. Repeat without an avatar image (text label only) and without the category (nothing).
- [x] T5 — Shared chat: badge on the start screen and messages, text label in the header, no badge on the header avatar.
  - Depends on: T2.
  - Touches: `apps/chat-bot/src/components/shared-chat/shared-chat-client-dto.ts` (add a boolean `isAiSimulated`) and `shared-chat-client-dto.test.ts` (same additions as in T4); `generic-shared-chat.tsx`, `character-shared-chat.tsx`, `learning-scenario-shared-chat.tsx`; `apps/chat-bot/src/components/chat/shared-header-bar.tsx`.
  - Covers: AC-5, AC-6, AC-7, AC-11, AC-13 (shared chat), AC-14 (shared chat), AC-15, AC-16.
  - Verify: `pnpm --filter ais-chat-app test -- shared-chat-client-dto`. Manually share an AI-labeled character and learning scenario and open them via invite code. Check the start-screen badge, the response badge, and that the header avatar has no badge while "KI-SIMULIERT" is beneath the name. Set the filter language to English and check "AI" and "AI-SIMULATED". Repeat without the category.
- [x] T6 — Extend the existing character e2e test.
  - Depends on: T1, T3, T5.
  - Touches: `apps/chat-bot/e2e/tests/character/create-character-chat.test.ts`, test `teacher can login, create and join shared dialogpartner chat` (`@smoke`). It already walks through the edit view, the overview card and the shared chat, so it covers the feature without a new test. Uses the existing fixture `e2e/fixtures/file-upload/sample.png`; S3 (RustFS) already runs in the e2e workflow.
  - Steps added: after `configureCharacter`, upload an avatar via the "Bild hochladen" input and confirm the crop dialog, then assert there is no badge yet (negative case for AC-13 and AC-22). Open the category dropdown, assert that the "Historische Persönlichkeiten & Zeitzeugen" option has the description as its accessible description (`toHaveAccessibleDescription`), select it and assert that the badge appears on the edit-view avatar. On `/characters`, assert the badge on the card. In the shared chat, assert the badge on the start screen, "KI-SIMULIERT" in the header and no badge on the header avatar, and after the first response the badge next to the message.
  - Covers: AC-1, AC-5, AC-6, AC-7, AC-8, AC-11, AC-17, AC-19, AC-20, AC-22 (end to end).
  - Verify: `cd apps/chat-bot && pnpm e2e e2e/tests/character/create-character-chat.test.ts`.
- [x] T7 — Documentation and quality gates.
  - Depends on: T1 to T6.
  - Touches: `docs/09-glossary.md` (one term row for the AI label).
  - Covers: Documentation impact; all ACs via the quality gates.
  - Verify: `pnpm format && pnpm lint && pnpm check-types && pnpm test`, checking each exit code. Run the existing e2e suites for characters, learning scenarios and assistants (`cd apps/chat-bot && pnpm e2e`), including `accessibility.test.ts`.

### Risks and notes

- The new assistant chat page (`assistants/d/[assistantId]/page.tsx`) does not pass a header title, so it gets no AI text label (see Decisions). The header is left unchanged.
- The badge must stay readable on the 44 px message avatar and keep AA contrast in all federal-state themes and in dark mode. A fixed dark badge with white text avoids depending on theme colors.
- The client DTOs deliberately expose only a boolean, not the filter attributes, so no additional entity data reaches students.
- `AssistantIcon` is called as a function, not rendered as a component; the flag is passed as a new argument.
- Tests were requested: unit tests where they guard logic or privacy (T2, T4, T5) and one extended e2e test (T6), no new e2e test. `packages/ui` has no test setup, and Radix dropdowns are brittle in jsdom, so the dropdown description is covered by the e2e test instead of a unit test.
- Remaining gaps, checked manually: the logged-in chat (AC-3, AC-4, AC-10, AC-12), the read-only view (AC-2), the trigger text (AC-21), other languages in the shared chat beyond the translation-key test (AC-16), and learning scenarios and assistants.
- Extending a `@smoke` test makes it slightly slower (one upload and a few assertions). Moving it out of the smoke set is a later decision for `e2e-test-recategorization`.
- The quality gates need Node ≥ 26.15.0 (`.nvmrc`), which is installed locally.

## Verification

- T1 — `pnpm --filter @ais-chat/ui check-types` and `lint` → Passed (exit 0).
- T1 — Quality gates: `pnpm format`, `pnpm lint`, `pnpm check-types` → Passed (exit 0). `pnpm test` → Passed (exit 0) on rerun. The first run had 3 timeouts at the 5 s limit in tests T1 doesn't touch (`mundo-search-tool`, `character-chat-service`, `learning-scenario-chat-service`), with the dev server and browser running alongside. They passed alone, and two more full runs passed, so I treat them as flaky under load.
- AC-17, AC-19 — Local chat-bot as `teacher1-by`, category dropdown in the `/characters` overview filter and in a new character's edit view → Passed: "(KI-Kennzeichnung in Chat und Übersicht)" is shown beneath "Historische Persönlichkeiten & Zeitzeugen" in smaller, muted text, aligned with the option text.
- AC-18 — Same dropdowns → Passed: no other option has a description, and their layout is unchanged. The admin dropdowns don't pass descriptions, so their code path is the same as before; not opened in the browser.
- AC-20 — Accessibility tree of the option → Passed: the accessible name is only the label, and the description comes from `aria-describedby`. A first version had the description in the name too, which would have been read twice; fixed with `aria-labelledby`.
- AC-21 — Option selected alone, dropdown closed → Passed: the trigger shows "Historische Persönlichkeiten & Zeitzeugen" without the description.
- T2 — `vitest run src/components/custom-chat/ai-label` → first failed as expected (modules missing), then Passed (12 tests). Removing the English key on purpose made the translation test fail for `en`, so the test catches missing translations.
- T2 — Quality gates: `pnpm format`, `pnpm check-types`, `pnpm test` → Passed (exit 0). `pnpm lint` first failed on an `<img>` in the badge test (`@next/next/no-img-element`); after replacing it with a plain element → Passed (exit 0).
- AC-15 — `ai-badge.test.tsx` → Passed: the visible badge text is the fixed string "AI", hidden from screen readers, with the translated text as screen-reader text. The components are not used in any view yet; they are checked visually in T3 to T5.
- T3 — Quality gates: `pnpm format`, `pnpm check-types`, `pnpm test` → Passed (exit 0). `pnpm lint` first failed on import order in the changed files; after `eslint --fix` → Passed (exit 0).
- AC-8, AC-13, AC-22, AC-23 — Local chat-bot, new character "TD-1422 Testfigur", avatar `sample.png` uploaded → Passed: no badge before the category is selected. Selecting "Historische Persönlichkeiten & Zeitzeugen" showed the badge at once, with the screen-reader text "KI-simuliert"; deselecting removed it and reselecting showed it again. Uploading `sample.jpg` as a new avatar kept the badge.
- AC-1, AC-13 — `/characters` → Passed: the card of the test character shows the badge; the other 4 cards (no category) don't.
- AC-2 — Read-only view `/characters/<id>` → Passed: the avatar shows the badge.
- AC-9 — The large avatars only show the badge when there is an image (`Boolean(pictureUrl)`), and `EntityCard` only renders `AiBadge` in the image branch. Not checked in the browser.
- Assistants and learning scenarios use the same components with the same change; not checked in the browser.
- T4 — `vitest run src/components/chat/chat-client-dto.test.ts` → first failed as expected (6 tests), then Passed. The DTOs expose `isAiSimulated` and never `filterGroup`, for all three entity types.
- T4 — Quality gates: `pnpm format`, `pnpm lint`, `pnpm check-types`, `pnpm test` → Passed (exit 0).
- AC-3, AC-10 — New chat `/characters/d/<id>` with the test character → Passed: the avatar on the start screen has the badge, and "KI-SIMULIERT" is shown beneath the name in the header.
- AC-4 — After sending "Hallo, wer bist du?" → Passed: the avatar next to the response has the badge, and the header label is still shown at the conversation URL `/characters/d/<id>/<conversationId>`.
- AC-10 (mobile) — The label is also rendered in the `sm:hidden` header block. The browser can't emulate a small viewport, so I checked this in the DOM only.
- AC-12, AC-13 (logged-in chat) — The header label doesn't depend on the avatar image, and both badge and label depend only on `isAiSimulated`. Not checked in the browser.
- T5 — `vitest run src/components/shared-chat/shared-chat-client-dto.test.ts` → first failed as expected (4 tests), then Passed. The shared DTOs expose `isAiSimulated` and never `filterGroup`.
- T5 — Quality gates: `pnpm format`, `pnpm check-types`, `pnpm test` → Passed (exit 0). `pnpm lint` first failed on import order in `shared-header-bar.tsx`; after `eslint --fix` → Passed (exit 0).
- AC-5 — Test character shared (invite code), `/ua/characters/<id>/dialog?inviteCode=…` → Passed: the start screen avatar has the badge.
- AC-6, AC-7, AC-11 — After sending a message → Passed: the avatar next to the response has the badge, and the header shows the avatar without a badge and "KI-SIMULIERT" beneath the name.
- AC-15, AC-16 — Filter language set to English only → Passed: the badge still shows "AI", and the header label shows "AI-SIMULATED" (screen-reader text "AI-simulated"). With German and English both selected, the locale stays German by design (only a single filter language sets the locale).
- Learning scenarios use the same `GenericSharedChat` for the start screen and header, so AC-5, AC-7 and AC-11 apply. Their shared chat shows no avatar next to responses today, so AC-6 has nothing to label there. Not checked in the browser.
- Shared chat page: the browser console shows a hydration mismatch and a "script tag" warning. Both also appear with the T5 changes stashed, so they existed before this change.
- T6 — `pnpm e2e e2e/tests/character/create-character-chat.test.ts --project chromium` → Passed (4 of 4). The extended test checks: no badge after the avatar upload, the option's accessible description, the badge in the edit view and on the overview card, and in the shared chat "KI-simuliert" in the header, no badge on the header avatar, and the badge next to the response. A new helper `uploadAvatar` was added to `e2e/utils/utils.ts`.
- T6 — With the rule broken on purpose (`historical-figures` replaced by `experts`), the extended test failed at the edit-view badge check (expected 1, received 0). The rule was restored afterwards.
- T6 — `pnpm format`, `pnpm lint`, `pnpm check-types` → Passed (exit 0).
- T7 — `docs/09-glossary.md`: new "AI label" row in the Chats table.
- T7 — Quality gates on the final branch: `pnpm format`, `pnpm lint`, `pnpm check-types`, `pnpm test` → Passed (exit 0).
- T7 — `pnpm e2e e2e/tests/character e2e/tests/learning-scenarios e2e/tests/assistant e2e/tests/accessibility.test.ts --project chromium` → 53 passed, 14 failed. The failures are in the "from template" tests (timeout waiting for the editor; the dev log shows `NoSuchKey` when the template avatar is copied in S3) and in the "school-wide sharing" tests (characters shared by another teacher are not found). With `apps/chat-bot` and `packages/ui` reset to `origin/main`, the same template and school-sharing tests also fail locally (4 of 7 in the character files), so they come from the local environment, not from this change. CI has to confirm them. `accessibility.test.ts` and the extended character test passed.

Test phase (`@test`, local chat-bot on port 38440 as `teacher1-by`, commit `5f4ddeac3`):

- Automated: `pnpm test` → Passed (exit 0). Covers the rule (`ai-label.test.ts`), the badge (`ai-badge.test.tsx`), the shared-chat translations (AC-16 key check), and both DTO projections (`isAiSimulated` only, no `filterGroup`). `pnpm e2e e2e/tests/character/create-character-chat.test.ts --project chromium` → Passed (4 of 4).
- AC-1, AC-2, AC-3, AC-4, AC-8, AC-10, AC-22 (learning scenario) — New learning scenario "TD-1422 Testszenario" with avatar `sample.png` → Passed: no badge before the category, badge right after selecting it in the edit view, on the overview card (no other card has one), in the read-only view, on the chat start screen and next to the response. "KI-SIMULIERT" is in the header of the new chat and of the conversation.
- AC-5, AC-7, AC-11 (learning scenario) — Shared via invite code → Passed: badge on the start screen. After "Zum Dialog", the header avatar has no badge and "KI-SIMULIERT" is beneath the name.
- AC-6 (learning scenario) — Not applicable: the shared learning-scenario chat shows no avatar next to responses.
- AC-9, AC-12 (assistant) — New assistant "TD-1422 Testassistent" with the category but no avatar → Passed: no badge in the edit view, on the overview card (placeholder icon instead) or in the chat. The reopened conversation `/assistants/d/<id>/<conversationId>` shows "KI-SIMULIERT" in the header.
- AC-10 (new assistant chat) — Not applicable by decision: the header of a new assistant chat shows no name, so no label (checked: 0 labels).
- AC-13, AC-14 (removal) — Category removed from "TD-1422 Testfigur" in the edit view; DB shows `categories: []` after autosave → Passed: no badge or label on the overview card, in the read-only view, in the logged-in chat or in the shared chat.
- AC-14 (adding) — Covered by T3 to T5 (category added in the edit view, then all views showed the label).
- AC-10 (mobile layout) — Not run in a small viewport; the browser can't emulate one. The label is present in the DOM of the mobile header block.
- AC-18 (admin dropdowns) — Not run in the browser; no admin caller passes a description, so the admin dropdowns use the unchanged layout.
- Contrast and dark mode for the badge and label — Not run (no automated contrast check for these elements). `accessibility.test.ts` passed in T7.

Review follow-up (finding 2, `AiBadge` wrapped block elements in a `<span>`):

- `AiBadge` now renders a `<div>` wrapper, so the large avatars (`CustomChatAvatarImage`, `CustomChatImageUpload`) no longer nest a `div` inside a `span`. All parents are `div` or `figure`, which may contain a `div`.
- `vitest run src/components/custom-chat/ai-label` → Passed (12 tests). `pnpm format`, `pnpm lint`, `pnpm check-types`, `pnpm test` → Passed (exit 0).
- Learning scenario overview card, read-only view, edit view and chat start screen → Passed: wrapper sizes are unchanged (60, 140, 140 and 100 px), the badge sits at the same corner offsets as before, and the console shows no DOM nesting warnings.

Review follow-up (finding 1, overview cards hid the badge from screen readers):

- The card link's `aria-label={name}` replaced its content, so the badge's screen-reader text was never announced. `AiBadge` now takes an optional `labelId` for its screen-reader text, and `EntityCard` adds that id to the link's `aria-describedby` (before the description) when the badge is shown.
- `vitest run src/components/custom-chat/ai-label` → the new `labelId` test first failed as expected, then Passed (13 tests).
- `pnpm e2e e2e/tests/character/create-character-chat.test.ts --project chromium` with the new check `toHaveAccessibleDescription(/KI-simuliert/)` on the card link → first failed as expected (received only the card description), then Passed (4 of 4).
- `pnpm format`, `pnpm lint`, `pnpm check-types`, `pnpm test` → Passed (exit 0).
- Browser → Passed: the card link of "TD-1422 Testszenario" (no description) is described by "KI-simuliert". Cards without the label keep their old description, and "TD-1422 Testfigur" (category removed, no description) has none. No console errors.
