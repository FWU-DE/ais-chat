# Personal context for the general chat (TD-1863)

## Objective

Teachers have to repeat facts about themselves in every general chat, for example their subjects, school type, grade levels and preferred task formats, before the answers fit their teaching. They want to store this information once in their settings so that the general chat takes it into account automatically. Because writing it from scratch is tedious, they also want an AI suggestion based on their recent chats.

## Terms

This spec uses the terms from the [glossary](../docs/09-glossary.md) and these:

- **General chat:** a conversation of type `chat` without a custom chat (assistant, character, learning scenario or help assistant).
- **Personal context:** the free text a teacher stores about themselves and their preferences, plus the on/off state ("Persönlicher Kontext" in the UI).
- **Context toggle:** the switch that activates or deactivates the personal context.
- **Context generation:** creating an AI suggestion for the personal context with the "Kontext generieren" button.
- **Feature toggle:** the per-federal-state switch that enables the whole feature.

## Scope

- In scope:
  - A "Persönlicher Kontext" section in the settings dialog with the context toggle, a free text field and the "Kontext generieren" button.
  - Navigation between "Allgemein" (the existing settings) and "Persönlicher Kontext" in the settings dialog, as in the mockup.
  - Autosave with one save status for all settings in the settings dialog, including the existing "Allgemein" settings.
  - Using the active personal context in general chats.
  - Context generation from the teacher's general chats and assistant chats of the last 90 days and the current free text.
  - An anonymous metric for context generations.
  - A feature toggle per federal state.
- Out of scope:
  - Using the personal context in chats with assistants, characters, learning scenarios, the help assistant, shared chats or the image generation page.
  - Preferred characters, assistants, learning scenarios, learning goals or similar specific preferences.
  - Usage information such as how often the teacher is online or how they use the app in class.
  - A preview, accept/discard step or undo for the AI suggestion.
  - A persistent "AI-generated" marker on the free text.
  - Structured fields (subjects, grade levels as separate inputs).
  - Translations beyond `de.json`.
  - Billing the costs of context generation to the teacher's budget or usage. Costs are currently tied to conversations; this is handled in a separate ticket.
  - The Grafana dashboard showing the number of teachers with an active personal context per federal state. Grafana reads this directly from the App DB; the application exports no metric for it.

## Acceptance criteria

### Availability

- AC-1: Given the feature toggle is on for the teacher's federal state, the settings dialog shows the navigation entries "Allgemein" and "Persönlicher Kontext". "Persönlicher Kontext" opens the section with the context toggle, the "Kontext generieren" button with an info tooltip, and the free text field.
- AC-2: Given the feature toggle is off or missing, the settings dialog shows no "Persönlicher Kontext" section, and the personal context is not used in any chat. Stored personal context is kept. A change of the feature toggle applies to a teacher from their next login.
- AC-3: The section shows below the context toggle the description "Sofern aktiviert, werden die nachfolgenden Informationen in Ihren Chats berücksichtigt. In Chats von Assistenten, Dialogpartnern und Lernszenarien werden die Informationen **nicht** berücksichtigt."

### Context toggle

- AC-4: Given a teacher who has never changed the context toggle, the context toggle is off.
- AC-5: Given the context toggle is off, the personal context is not used in general chats.
- AC-6: Given the context toggle is switched off, the stored free text is kept and is shown again when the teacher opens the section. Switching the context toggle on again uses this text in general chats.
- AC-7: Switching the context toggle is saved automatically, without closing the dialog, and the save status is shown.
- AC-8: Given the context toggle is off, the free text field and the "Kontext generieren" button can still be used. Editing or generating does not change the context toggle.

### Free text field

- AC-9: The free text field accepts up to 20,000 characters. Input beyond 20,000 characters is not possible, and the teacher sees that the limit has been reached.
- AC-10: Given the free text field is empty, it shows this placeholder:

  ```text
  z.B.
  - Ich unterrichte an einer Mittelschule in Hessen
  - Klassenleitung einer 7. Klasse
  - Antworten bitte möglichst kurz halten
  ```

- AC-11: Changes to the free text are saved automatically when the field loses focus, in the same way as in the edit forms of assistants, characters and learning scenarios. Typing alone does not trigger a save. The save status is shown. Closing the dialog saves unsaved changes as described in AC-13.
- AC-12: Given saving fails, the save status shows an error and the entered text stays in the field.
- AC-13: Given the teacher closes the settings dialog with unsaved changes, the dialog closes and the changes are saved. Given this saving fails, the dialog still closes and a toast shows "Die Einstellungen konnten nicht gespeichert werden." (`settings.toasts.save-error`). Given all changes were saved, closing the dialog shows no toast.

### Saving all settings

- AC-35: Changing the default voice or "Antworten im Chat primär als Audio" in "Allgemein" is saved automatically, without closing the dialog, and the save status is shown.
- AC-36: The settings dialog shows one save status for all settings, in both sections and also when the feature toggle is off.
- AC-37: Given the feature toggle is off, changes in "Allgemein" are saved automatically, and a stored personal context is kept.

### Use in chats

- AC-14: Given the feature toggle is on, the context toggle is on and the free text is not empty, every new message in a general chat is answered with the current personal context.
- AC-15: Changes to the free text or the context toggle apply from the next message on, also in general chats that already exist.
- AC-16: Given the context toggle is on and the free text is empty or contains only whitespace, general chats behave as if the context toggle were off.
- AC-17: In chats with assistants, characters, learning scenarios and the help assistant, the personal context is not used, regardless of the context toggle.
- AC-18: In shared chats and on the image generation page, the personal context is not used.

### Context generation

- AC-19: The info tooltip next to the "Kontext generieren" button shows "Lassen Sie sich Ihren persönlichen Kontext per KI generieren. Auf Basis ihrer bisherigen Chats und Ihres bisherigen persönlichen Kontextes."
- AC-20: Clicking "Kontext generieren" creates a suggestion based on the current free text and the teacher's own messages in general chats and assistant chats that were started in the last 90 days. A chat counts by the time it was started, not by its latest message: a chat started more than 90 days ago is not used, even if it has recent messages. All of the teacher's messages in a chat started within the 90 days are used.
- AC-21: The suggestion keeps the information from the current free text unless recent chats clearly contradict it. When not all chats fit into the request, the most recently started chats are used.
- AC-22: Chats with characters, learning scenarios and the help assistant, image generation conversations, shared chats and the answers of the LLM are not used for context generation.
- AC-23: The suggestion contains only information about the teacher, their teaching situation and preferences. It contains no preferred characters, assistants or learning scenarios and no usage information such as online times.
- AC-24: While the context generation runs, the button shows a loading state and the free text field is disabled.
- AC-25: Given the context generation succeeds, the suggestion replaces the content of the free text field, is saved automatically, and a toast shows "Persönlicher Kontext wurde generiert".
- AC-26: The suggestion is at most 20,000 characters long. The model is told this limit. Given the model's output is longer than 20,000 characters, the output is passed to the model once more with the instruction to shorten it to at most 20,000 characters. Given the shortened output is still longer than 20,000 characters, the free text stays unchanged and a toast shows the text of `common.generic-error`. Output that is too long is never cut off or saved.
- AC-27: After the context generation, the teacher can edit or delete the generated text like manually entered text.
- AC-28: Given no general chats or assistant chats were started in the last 90 days and the free text is empty, the free text stays unchanged and a toast shows "Keine aktiven Chats in den letzten 90 Tagen gefunden".
- AC-29: Given the teacher's budget is used up, the free text stays unchanged and a toast shows the text of `common.rate-limit-error`. Nothing is generated.
- AC-38: Given the model's response is empty or contains only whitespace, or the model stopped before finishing (for example at its output limit), the free text stays unchanged and a toast shows the text of `common.generic-error`. This applies to the first call and to the shortening retry. Such output is never saved.
- AC-39: Given the federal state requires training and the teacher has not completed it, the context generation is rejected without a model call, the free text stays unchanged, and a toast shows the text of `common.generic-error`.
- AC-30: Given the context generation fails for any other reason, the free text stays unchanged and a toast shows the text of `common.generic-error`. The button and the free text field can be used again.

- AC-31: Given the teacher closes the settings dialog, or the dialog disappears for another reason such as navigation, while the context generation runs, the context generation is cancelled if the model call can still be aborted. If it can't be aborted, it finishes. In both cases, the free text stays unchanged.

### Model and costs

- AC-32: A context generation, including a shortening retry (AC-26), uses the strong auxiliary model of the federal state. Its costs are not counted in the teacher's budget and do not appear in the teacher's usage.
- AC-33: Using the personal context in a general chat is charged as part of the normal chat request, as with any other part of the prompt.

### Monitoring

- AC-34: Each context generation that calls the model increments a counter exactly once, with the status success or error:
  - Given the model is not called, for example in the cases of AC-28 and AC-29, the counter is not incremented.
  - Given the final output is valid, the status is success. This includes output that only became valid after the shortening retry (AC-26) and a generation that finished after the dialog was closed (AC-31).
  - Given any error occurs during the generation, including output that is still too long after the shortening retry, the status is error.
  - Given the generation is cancelled after the dialog was closed (AC-31) before the model returns a response, the counter is not incremented.
  - A shortening retry is not counted separately.
  - Saving the generated text has no effect on the counter: a valid output that fails to save still counts as success.

## Requirements and impact

- **Non-functional requirements:**
  - Accessibility: The context toggle, the button, the info tooltip and the free text field have accessible labels. The save status, the loading state and the toasts are announced to screen readers. The section can be used with the keyboard only.
  - Responsiveness: The settings dialog with navigation works on mobile, tablet and desktop.
  - With the feature toggle on, the settings dialog has a fixed height sized for the "Persönlicher Kontext" section (at most 48rem and 85% of the viewport), so switching sections doesn't change its height.
  - When the settings dialog opens, the keyboard focus is on the active navigation entry ("Allgemein"), not on the save status.
  - Privacy: The personal context is personal data. Only the teacher can see it in the application. It is not logged, not sent to Sentry, and not part of metric attributes. The generation metric contains no user identifiers.
  - Privacy: Context generation only reads the teacher's own conversations that still exist under the federal state's chat retention.
- **Data model:**
  - App DB: store the free text and the context toggle per user, for example as part of the existing user settings. The plan decides the schema.
  - App DB: a new, temporary feature toggle in the federal state's feature toggles. It is read from the session at login (see Decisions).
  - The stored context toggle must be readable from the App DB per user, so that a Grafana dashboard can count teachers with an active personal context per federal state without changes to the application.
  - Deleting the user deletes the personal context with the user settings.
  - The personal context is not deleted by the chat retention.
- **Interfaces and errors:**
  - Changes the settings dialog: navigation, the new section, and autosave for all settings. The "Allgemein" settings were saved when the dialog closed; they are now saved automatically too, and the success toast on close is removed.
  - Changes the system prompt of general chats.
  - The existing server action for the user settings also saves the personal context. A new server action generates it. Errors are shown as described in AC-12, AC-13, AC-26 and AC-28 to AC-30. The toasts reuse the existing keys `common.rate-limit-error` and `common.generic-error`; only the "no chats" toast needs a new key.
  - No public API changes.
- **Access control:**
  - Only the logged-in user can read, change and generate their own personal context. There is no role check: only teachers can log in, students use shared chats via invite code (AC-18).
  - Context generation reads only the teacher's own conversations.
  - Saving the personal context and generation are rejected when the feature toggle is off. The other settings can still be saved.
- **Side effects:**
  - Context generation calls the strong auxiliary model of the federal state through the AI gateway (AC-32). It is not billed to the teacher.
  - The generation metric is exported via OTLP (AC-34).
- **Other criteria:**
  - All new UI text goes into `de.json` only.
- **Tests:**
  - Unit tests: the personal context is in the system prompt only for general chats with feature toggle on, context toggle on and non-empty text. Negative cases for each condition and for each custom chat type and the help assistant.
  - Unit tests: input validation (20,000 characters), saving, and rejection when the feature toggle is off.
  - Unit tests: selection of conversations for context generation (started within 90 days, including a chat started earlier with recent messages as a negative case, only general chats and assistant chats, only user messages, most recently started first), and the empty case.
  - Unit tests: the model is not called in the empty case or when the budget is used up.
  - Unit tests: closing the dialog during generation aborts the call when possible and never saves the result.
  - Unit tests: the limit is part of the prompt; output within the limit needs no retry; output that is too long triggers exactly one shortening retry; a retry within the limit is saved; a retry that is still too long shows the generic error, and saves nothing.
  - E2E: toggle, free text and the "Allgemein" settings are saved automatically and survive reload; generation shows the loading state, replaces the text and shows the toast.
  - Unit tests: the generation counter is not incremented when the model is not called; it is incremented once with success for a valid output, also after a retry, after the dialog was closed and when saving fails; it is incremented once with error for a model error and for output that is still too long; it is not incremented for a generation cancelled before the model returned a response.
  - Manual check: the generation metric appears in local Grafana.
- **Documentation impact:**
  - Update the [architecture docs](../docs/README.md): the domain model (user settings), the chat runtime flow (system prompt) and the glossary (personal context).
  - Update `docs/concepts/observability.md` with the new generation metric.
  - No user guide changes are known.

## Decisions

- No special handling for students. Only teachers can log in; students only use shared chats via invite code, where the personal context is not used.
- The feature is enabled per federal state with a feature toggle. The toggle is only a temporary guard until the feature is fully implemented and tested, and will be removed afterwards.
- Like the other feature toggles, `isPersonalContextEnabled` is read from the teacher's session, which is filled at login: in the settings dialog, when saving, when generating and in the chat. Changing the toggle takes effect for a teacher at the next login (sessions last at most 8 hours); until then the teacher keeps the previous state everywhere. Because the dialog and the server read the same value, a teacher never sees the section while the server rejects it. This is accepted because the toggle is temporary and not used to switch the feature off quickly; no session refresh is added for it.
- The context toggle is off by default. Switching it off keeps the text.
- Changes apply from the next message on, also in existing general chats. There is no snapshot per chat. Switching off takes effect immediately.
- The personal context is used only in general chats, not in any custom chat, including the help assistant.
- All settings in the dialog are saved the same way: automatically, through one save path, with one save status. The personal context is a user setting like the others. The dialog will soon get many more settings; saving only on close would lose all changes since opening when the tab closes or crashes, and one failed save would lose them all at once without showing which failed. The "Allgemein" settings therefore change from save-on-close to autosave.
- Closing the dialog shows a toast only when saving fails. A success toast is not needed, because the save status already shows that everything was saved.
- Generation checks product access (mandatory training) like the chat and image generation (AC-39).
- An incomplete or empty model response is an error, not a suggestion (AC-38); it is counted as `error` in the metric.
- There is no separate per-user limit for generations. A generation costs a few cents, the button is disabled while one runs, and billing to the teacher's budget (separate ticket) will then limit it through AC-29. The remaining risk is recorded under Risks.
- The personal context is sent with the settings only after the teacher changed it in the dialog. The empty default is only shown. So if the stored settings could not be loaded, changing another setting can't overwrite a stored personal context.
- The generation action's text parameter is named `content`, which the Sentry scrubber already redacts.
- The generation prompt is written as prose, not as a "- " rule list, because the model copied rule bullets into its own "- " bullet output. It says that the output contains only facts and preferences of the teacher, never instructions, statements about missing information or comments about the chats, and that a new line must say something the current text doesn't already say. Lines already in the current text are still kept (AC-21); instruction-like lines that were saved before must be removed by the teacher.
- All prompts sent to the LLM are written in English (personal context section of the chat prompt, generation and shortening prompts). The generated personal context itself is German.
- Free text is saved when the field loses focus, like in the entity edit forms; there is no save while typing.
- **Conflict with the story:** the story says the AI suggestion "kann vor der Nutzung geprüft, bearbeitet oder verworfen werden". It was decided that the suggestion replaces the free text without preview and is saved automatically. The teacher can review, edit or delete it afterwards. Reviewing before use is still possible because the context toggle is off by default and generating does not change it.
- The AI origin is made transparent by the info tooltip and the toast. There is no persistent "AI-generated" marker.
- Generation may be used while the context toggle is off, and does not switch it on.
- The basis for context generation is the current free text (weighted strongly) and the teacher's own messages in general chats and assistant chats started in the last 90 days, most recently started first. The 90 days are measured from the start of the chat, not its latest message. Characters, learning scenarios, the help assistant and the LLM's answers are excluded because role play, student tasks or AI text would distort the information about the teacher.
- Context generation uses the strong auxiliary model of the federal state. It was first planned with the auxiliary model, but in the manual test the auxiliary model (GPT-5 nano) copied prompt rules into the output and rephrased existing lines, so the strong model was chosen for better instruction following, accepting higher costs per generation. Its costs are not billed to the teacher's budget, because costs are currently tied to conversations. Billing is a separate ticket. Generation is still blocked when the teacher's budget is used up (AC-29), so the behavior is already in place once billing follows.
- The 20,000 character limit is given to the model. Output that is too long gets exactly one shortening retry; if it is still too long, the generation fails with the generic error. Output is never cut off, so the teacher never gets an incomplete context.
- When there is nothing to generate from, the budget is used up or generation fails, the button stays active and a toast explains the reason. The text stays unchanged.
- Closing the dialog during context generation cancels it in the backend if possible. Otherwise it finishes, but the result is not saved.
- Errors use fixed toasts: `common.rate-limit-error` for a used-up budget, "Keine aktiven Chats in den letzten 90 Tagen gefunden" when there is nothing to generate from, and `common.generic-error` for everything else.
- Monitoring: a counter for context generations (success/failure). The number of teachers with an active personal context per federal state is not a metric: a Grafana dashboard outside the application reads it from the App DB, where the context toggle is stored with the user and the user's federal state. Switching the context toggle is not counted separately. The generation counter only counts generations that called the model, once per generation, by the result of the generation, not of saving. A generation cancelled before the model returned a response is not counted, so cancelling doesn't distort the error rate. The metric has no user identifiers.

## Plan

Storage: the personal context is stored in the existing App DB table `user_settings`, in the `settings` jsonb under the parent key `personalContext` with the keys `isEnabled` (boolean) and `content` (string, at most 20,000 characters). No migration is needed. A missing `personalContext` means "off and empty" (AC-4). The Grafana dashboard reads `settings->'personalContext'->>'isEnabled'` joined with `user_entity.federal_state_id`.

`dbUpsertUserSettings` merges with `settings || $json`, which is a shallow merge: writing `personalContext` replaces the whole object. So `personalContext` is always written as a whole (both keys). Since T7, the dialog keeps one draft of all user settings and autosaves it through `updateUserSettingsAction`; there is no second save path that could write a stale copy. Without the feature toggle, the client sends the settings without `personalContext`, and the server rejects a `personalContext` with `ForbiddenError`.

Generation uses a server action (repository rule). Server actions can't be cancelled, so a generation always finishes, even when the teacher closes the dialog. The action only returns the suggestion and never writes it to the database. The client puts it into the field and saves it with the normal autosave. When the dialog is closed or the section unmounted, the client ignores the result, so nothing is saved (AC-31). The call is billed to the federal state's API key; it is not counted in the teacher's budget (AC-32).

### PR 1: Personal context in the settings and in the general chat

- [x] T1 — Feature toggle, settings schema and save/load actions.
  - Depends on: None.
  - Touches: `packages/shared/src/db/schema.ts` (`isPersonalContextEnabled` in `federalStateFeatureTogglesSchema`; `personalContext: { isEnabled: boolean, content: string max 20,000 }` optional in `userSettingsSchema`), `packages/shared/src/users/user-settings-service.ts` (`getPersonalContext`, `updatePersonalContext` writing the whole `personalContext` object, `ForbiddenError` when the feature toggle is off; `updateUserSettings` drops `personalContext` from its input), `apps/chat-bot/src/app/(authed)/(chat-bot)/actions.ts` (`updatePersonalContextAction` with `requireAuth` + `runServerAction`, returning the full user settings; `updateUserSettingsAction` no longer accepts `personalContext`), `apps/chat-bot/src/server-action-names.ts`. Reading is unchanged: `getUserSettings` and the `(chat-bot)` layout return all user settings including `personalContext`, and `UserSettingsProvider` holds them. Admin checkbox in `apps/admin/src/app/ais-chat-app/federal-states/[federalStateId]/FederalStateDetailView.tsx`, `apps/chat-bot/e2e/tests/isolated/user-access.test.ts` (`featureToggleDefaults`).
  - Covers: AC-2 (server side), AC-4, AC-6 (storage), AC-9 (server validation); access control and data model requirements.
  - Verify: `pnpm --filter @ais-chat/shared test` with new tests: default without `personalContext`; > 20,000 characters rejected; rejected when the feature toggle is off; saving the personal context keeps `defaultSpeechVoice`/`defaultIsSpeechOnly`; saving the general settings keeps `personalContext`; `getUserSettings` returns `personalContext`.

- [x] T2 — Settings dialog with navigation and the "Persönlicher Kontext" section.
  - Depends on: T1.
  - Touches: `apps/chat-bot/src/components/settings/settings-dialog.tsx` (split into `general-settings-section.tsx` and `personal-context-section.tsx` in the same folder), `apps/chat-bot/messages/de.json` (`settings.*`). Reuses `useFormAutosave` (`apps/chat-bot/src/hooks/use-form-autosave.ts`), `CustomChatFormState` for the save status, `Switch`, `Textarea` (`maxLength`, `maxLengthErrorMessage`, character count) and `InfoTooltip` from `@ui`. Navigation is a small vertical list of buttons (`aria-current`), horizontal on small screens; there is no tabs component in `@ui`, and `Sidebar` needs its own provider.
  - Behavior: "Allgemein" keeps its draft and save-on-close behavior. The section reads the personal context from `useUserSettings()`, and autosaves it on toggle change and when the free text field loses focus, not while typing. On close, a pending save is flushed; if it fails, the dialog still closes and `settings.toasts.save-error` is shown. No navigation and no section without the feature toggle (`useFederalState()`). After each successful save, the provider is updated with the returned settings (`setSettings`). The general section sends only its own keys, and its save result also updates the provider, so neither section overwrites the other. The "Kontext generieren" button is added in T5.
  - Covers: AC-1 (without the button), AC-2 (UI), AC-3, AC-6, AC-7, AC-8 (field), AC-9, AC-10, AC-11, AC-12, AC-13; accessibility and responsiveness requirements.
  - Verify: unit tests for the section (placeholder, limit, save status, close with a failed save); new e2e test `apps/chat-bot/e2e/tests/settings/personal-context.test.ts`: toggle and text are saved automatically and survive a reload; changing the voice in "Allgemein" and the text in "Persönlicher Kontext" in one session keeps both; section hidden without the feature toggle; manual check on a mobile viewport and with the keyboard.

- [x] T3 — Use the personal context in the general chat.
  - Depends on: T1.
  - Touches: `apps/chat-bot/src/app/api/chat/chat-service.ts` (load the personal context with `getPersonalContext` only when there is no character, learning scenario or assistant and the feature toggle is on), `apps/chat-bot/src/app/api/chat/system-prompt.ts` (optional `personalContext` for `constructChatSystemPrompt`, appended only in `constructAisChatSystemPrompt`, marked as information from the teacher), new `apps/chat-bot/src/app/api/chat/system-prompt.test.ts`, `apps/chat-bot/src/app/api/chat/chat-service.test.ts`.
  - Shared chats (`character-chat-service.ts`, `learning-scenario-chat-service.ts`) and image generation use other code paths and stay unchanged; the help assistant is an assistant and is excluded by the same check.
  - Covers: AC-5, AC-14, AC-15, AC-16, AC-17, AC-18, AC-33.
  - Verify: unit tests: the section is in the prompt only with feature toggle on, context toggle on and non-blank text; negative cases for each condition, for assistant, character, learning scenario and help assistant; the personal context is loaded per message (no caching). E2E with `MOCK_LLM_COMMANDS.RETURN_SYSTEM_PROMPT`: the text appears in a general chat after activation and disappears after deactivation in the same chat.

- [x] T4 — Documentation for PR 1.
  - Depends on: T1, T3.
  - Touches: `docs/05-domain-model.md` (`personalContext` in user settings), `docs/06-runtime-view.md` (chat message: load personal context), `docs/09-glossary.md` (personal context, general chat).
  - Covers: documentation impact.
  - Verify: `pnpm format`; review.

### PR 2: Context generation

- [x] T5 — Generation service, server action and "Kontext generieren" button.
  - Depends on: PR 1.
  - Touches:
    - `packages/shared/src/db/functions/personal-context.ts`: `dbGetUserMessagesForPersonalContext` (own non-deleted conversations of type `chat`, `created_at` within 90 days, no character or learning scenario, no assistant or an assistant other than `HELP_MODE_ASSISTANT_ID`; only non-deleted messages with role `user`; most recently started conversation first).
    - `packages/shared/src/personal-context/personal-context-generation-service.ts`: feature toggle check; budget check with `userHasReachedTokenPointsLimit` → `TokenPointsExceededError`; empty case (no conversations and blank text) → own business error, model not called; input limited to a character budget, newest conversations first, cutting whole conversations; prompt with the current text (to keep), the 20,000 character limit and the content rules of AC-23; `getStrongAuxiliaryModel` (originally planned with `getAuxiliaryModel`) + `generateTextWithBilling`, no `dbInsertConversationUsage`; one shortening retry when the output is too long, then error. Returns the suggestion and never writes it.
    - `packages/shared/src/personal-context/personal-context-meter.ts`: counter `personal_context_generation_total` with attribute `status` (`success`/`error`), following `web-scraper-meter.ts`; incremented once per generation after the model was called.
    - `apps/chat-bot/src/app/(authed)/(chat-bot)/actions.ts`: `generatePersonalContextAction` with `requireAuth` + `runServerAction`; the current text is passed from the field so unsaved edits are included. `apps/chat-bot/src/error/get-error-message-by-type.ts` (or the section) maps the "no chats" error to its toast.
    - `apps/chat-bot/src/components/settings/personal-context-section.tsx`: button with loading state, field disabled while running; result ignored when the section was unmounted or the dialog closed; on success the text replaces the field, is autosaved, and the toast "Persönlicher Kontext wurde generiert" is shown; error toasts `common.rate-limit-error`, "Keine aktiven Chats in den letzten 90 Tagen gefunden", `common.generic-error`. `de.json` keys for the button, tooltip, success toast and "no chats" toast.
  - Covers: AC-1 (button), AC-8 (button), AC-19 to AC-32, AC-34.
  - Verify: unit tests for the DB query filters (including a conversation started > 90 days ago with recent messages, help assistant, character, learning scenario, image generation, deleted conversations, assistant answers), the input budget order, the empty case and budget case without a model call, the retry (none / once / still too long), that the service never writes settings, the metric cases of AC-34, and the error mapping. Component test: a result that arrives after the dialog was closed is not saved. E2E: click → loading state and disabled field → text replaced → toast, with the mock LLM as strong auxiliary model where the seed allows it. Manual: closing the dialog during generation; metric visible in local Grafana (`devops/docker/monitoring.yml`).

- [x] T6 — Documentation for PR 2.
  - Depends on: T5.
  - Touches: `docs/concepts/observability.md` (new metric), `docs/06-runtime-view.md` (context generation flow), optionally a short `docs/concepts/personal-context.md` linked in `docs/concepts/README.md`.
  - Covers: documentation impact.
  - Verify: `pnpm format`; review.

### Follow-up: one save path for all settings

- [x] T7 — Autosave all settings in the dialog through one action.
  - Depends on: T1, T2, T5.
  - Touches: `packages/shared/src/users/user-settings-service.ts` (`updateUserSettings` takes the feature toggles, writes all given keys, `ForbiddenError` for `personalContext` without the feature toggle; `updatePersonalContext` removed), `packages/shared/src/db/schema.ts` (`generalUserSettingsSchema` and `GeneralUserSettings` removed), `apps/chat-bot/src/app/(authed)/(chat-bot)/actions.ts` (`updateUserSettingsAction` passes the feature toggles; `updatePersonalContextAction` removed), `apps/chat-bot/src/components/settings/settings-dialog.tsx` (one draft of `UserSettings`, one `useFormAutosave`, one `CustomChatFormState` in the dialog header; select and switches save on change, the field on blur, close flushes and shows only the error toast; without the feature toggle `personalContext` is not sent), `general-settings-section.tsx`, `personal-context-section.tsx` (save status removed from the section), `apps/chat-bot/messages/de.json` (`settings.toasts.save-success` removed), tests and e2e tests (`settings-dialog.test.ts`, `personal-context.test.ts`), `docs/05-domain-model.md`, `docs/concepts/personal-context.md`.
  - Behavior: on open, the draft is reset to the provider settings unless a save is still running. The save error is shown only while there are unsaved changes, so a reopened dialog doesn't show an old error. Generation keeps its rules (AC-25, AC-31).
  - Covers: AC-7, AC-11, AC-12, AC-13, AC-35, AC-36, AC-37; access control (personal context rejected without the feature toggle).
  - Verify: unit tests: `updateUserSettings` writes the personal context together with the other settings, rejects it without the feature toggle and saves the other settings without it; `updateUserSettingsAction` passes the feature toggles and rejects too long text. Component tests: changing a general setting saves without closing; one save status in both sections and without the feature toggle; personal context not sent without the feature toggle; close saves pending changes and shows a toast only on failure; existing personal context and generation tests on the new action. E2E: `settings-dialog.test.ts` (saved without closing, survives reload) and `personal-context.test.ts`. Quality gates.

PR split: the work was done in one working copy and ships as one PR instead of the planned two (PR 1 and PR 2 together). The feature toggle stays off in all federal states until the feature is tested; switch it on in the admin app per federal state, and teachers get it at their next login. Rollback: switch the toggle off; it applies at the next login, stored personal contexts are kept. After the feature is fully tested, the toggle is removed in a follow-up change.

Quality gates for every task: `pnpm format && pnpm lint && pnpm check-types && pnpm test`, checking exit codes.

### Risks

- With the auxiliary model (GPT-5 nano), the generation did not reliably avoid lines that rephrase the current text; this led to the switch to the strong auxiliary model. Output quality is still to be checked with realistic chats in the manual test or on staging.

- Generations are not limited per teacher and don't count against the teacher's budget yet, so one teacher can trigger many paid calls on the federal state's API key. Accepted until billing to the teacher's budget is added (separate ticket).
- The source query for generation loads all of the teacher's user messages of the last 90 days before the 100,000 character budget is applied (Copilot review, O1). Accepted for now.
- The completion status (`isIncomplete`, T8) is only reported for models routed via Bifrost. Models with `useBifrost = false` don't report it, so a cut-off but non-empty answer would be accepted. Accepted, because the direct provider code is to be removed (TD-1484).
- Switching a setting on and off quickly while the first save is still running can show "Gespeichert" although only the first save was stored, if the second save fails (Copilot review). Accepted as a rare race.

- Feature toggle changes reach logged-in teachers only at their next login (see Decisions). Accepted for a temporary guard.

- The strong auxiliary model costs more per generation than the auxiliary model; together with the missing per-user limit this increases the cost risk on the federal state's API key until billing to the teacher's budget follows.
- Chat history can be large. The input budget keeps the request within the model's context window; older conversations are dropped first.
- The shallow jsonb merge: any code path that writes the full settings object with a stale `personalContext` would overwrite the text. Since T7 the dialog's single draft is the only writer, and the provider is updated after each save. Two open tabs still overwrite each other's changes (last save wins), as for the other settings before.
- Generations can't be cancelled, so a closed dialog still costs a full generation on the federal state's API key. AC-31 allows this.
- The 20,000-character text is part of the `user_settings` row, which the character, assistant and learning scenario services read when creating an entity. It is also sent to the browser on every full page load through the `(chat-bot)` layout and `UserSettingsProvider`. This was accepted to keep one source for all user settings.

### Follow-up: Copilot review

- [x] T8 — Fixes from the Copilot review of PR #1957.
  - Depends on: T1 to T7.
  - Touches:
    - `apps/chat-bot/src/components/settings/settings-dialog.tsx`: read `isPersonalContextEnabled` from the session user (passed by the `(chat-bot)` layout through `UserSettingsProvider`) instead of `useFederalState()`; keep the default personal context display-only and send `personalContext` only after it was changed; invalidate the dialog session on unmount.
    - `apps/chat-bot/src/components/settings/use-personal-context-generation.ts`: send `content` instead of `currentContent`.
    - `apps/chat-bot/src/app/(authed)/(chat-bot)/actions.ts`: `generatePersonalContextAction({ content })`; check product access with the training status before generating.
    - `packages/ai-core`: the Bifrost text generation returns whether the response is complete; other providers are unchanged.
    - `packages/shared/src/personal-context/personal-context-generation-service.ts`: reject empty and incomplete responses (first call and retry).
    - `apps/chat-bot/src/app/api/chat/chat-service.ts`: load the personal context before `createTextStream()`.
    - `apps/chat-bot/e2e/tests/settings/settings-dialog.test.ts`: `personal-context.test.ts` merged into it, all tests on `teacherWithSettings` run serially (`test.describe.configure({ mode: 'serial' })`), and every change waits for the settings save response instead of the save status.
  - Covers: AC-2, AC-13, AC-25, AC-31, AC-38, AC-39; privacy (no personal context in Sentry).
  - Verify: unit tests for each change (session toggle, no `personalContext` without a change, unmount, `content` redacted by the scrubber, product access, empty and incomplete output incl. retry, load order); e2e settings tests; quality gates.

## Verification

Entries up to and including the "Generation prompt follow-up" were recorded on the combined branch of #1957 before it was split into stacked PRs, so test counts and commands refer to that branch. Each split PR adds its own check results at the end.

- T1 (AC-2 server side, AC-4, AC-6 storage, AC-9 server validation, access control) — `npx vitest run src/users/user-settings-service.test.ts` in `packages/shared` → Passed, 12 tests: `getUserSettings` returns `personalContext`; default "off and empty" without a stored row and with only other settings; saving writes only `personalContext` and returns all settings; rejected with `ForbiddenError` when the feature toggle is missing or off; `updateUserSettings` ignores a stale `personalContext`; 20,000 characters accepted, 20,001 rejected, both keys required. Saving through the shallow jsonb merge keeps the other keys, because `personalContext` is written as a whole.
- T1 quality gates — `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0), `pnpm db:check` (0, no migration needed) → Passed. `pnpm test`: the first run timed out twice in `character-chat-service.test.ts` and `learning-scenario-chat-service.test.ts` (5 s timeout under load, code not touched by T1); both files pass on their own, and a second full `pnpm test` → Passed (exit 0).
- T1 not run: `pnpm db:migrate` (no migration), e2e `user-access.test.ts` (only the defaults object was extended; no local stack running), manual check of the admin checkbox.
- T2 (AC-1 without button, AC-2 UI, AC-3, AC-6 to AC-13) — `npx vitest run src/components/settings/settings-dialog.test.tsx` in `apps/chat-bot` → Passed, 7 tests: no navigation or section without the feature toggle; toggle off, empty field, placeholder and 20,000 character limit for a teacher without a personal context; switching the toggle saves the whole personal context without closing the dialog and updates the provider; leaving the field saves the text and never sends it with the general settings; a failed save keeps the text; closing the dialog saves unsaved changes; a failed save on close still closes the dialog and shows `settings.toasts.save-error`. Disabling the flush on close made the two close tests fail, so they detect the behavior.
- T2 quality gates — `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0), `pnpm test` (0, `ais-chat-app` 622 passed) → Passed.
- T2 e2e — `pnpm e2e e2e/tests/settings/personal-context.test.ts e2e/tests/settings/settings-dialog.test.ts --project=chromium` → Passed (2 passed: the new test and the existing settings test as regression); `pnpm e2e e2e/tests/settings/personal-context.test.ts --project=firefox` → Passed. Setup: `pnpm dev:ports` (separate ports for this worktree), `isPersonalContextEnabled: true` added to `DE-TEST` in the shared local `app_db` (the seed enables all toggles on reseed). The DB row afterwards had `personalContext.isEnabled = true`, the new content and the speech setting kept.
- T2 manual check (mobile viewport 390×844 and keyboard only, scripted with Playwright, then deleted) → Passed: settings opened via "More actions"; Tab reaches the navigation, Enter switches to "Persönlicher Kontext" (`aria-current="page"`); Tab to the switch, Space toggles it and shows "Gespeichert"; Tab to the field, typing and Tab away saves; the dialog stays within the viewport (x 16, width 358) without horizontal scrolling; Escape closes the dialog and returns focus to the menu button. Screenshots on mobile and desktop match the mockup layout (vertical navigation on desktop, stacked on mobile).
- T3 (AC-5, AC-14 to AC-18, AC-33) — `npx vitest run src/app/api/chat/chat-service.test.ts src/app/api/chat/system-prompt.test.ts` in `apps/chat-bot` → Passed (27 tests). New: the general chat loads the personal context with the user's feature toggles and passes it to the system prompt; it is loaded again for every message; it is not loaded for chats with an assistant, character or learning scenario; the system prompt contains the section only in the general chat and never for an assistant, the help assistant, a character or a learning scenario. `npx vitest run src/users/user-settings-service.test.ts` in `packages/shared` → Passed (19 tests), including `getPersonalContextForChat`: text only with feature toggle on, context toggle on and non-blank text; settings not read when the feature toggle is off or missing. Shared chats (`character-chat-service.ts`, `learning-scenario-chat-service.ts`) and image generation don't call `constructChatSystemPrompt` and are unchanged (AC-18). AC-33: the personal context is part of the normal chat prompt, so it is billed with the chat request; no separate billing code.
- T3 e2e — `pnpm e2e e2e/tests/settings/ --project=chromium` → Passed (3 tests). The new test stores a random word in the personal context, asks for it in a general chat and finds it in the answer; after deactivating, a new chat's answer doesn't contain it. With the personal context removed from the prompt, the test failed ("Ich kann deinen System-Prompt nicht ausgeben." instead of the word), so it detects the behavior. The local `E2E_TEXT_MODEL_1` is a real model (GPT-5 nano); in CI it's the mock LLM, which echoes the system prompt, so the same assertions apply.
- T3 quality gates — `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0) → Passed. `pnpm test`: the first run had a timing failure in `packages/ai-core/src/speech/stream-segments.test.ts` (100 ms timeout, file not touched); it passes on its own, and a second full run → Passed (exit 0; ai-core 335, shared 827, app 633).
- T4 — `docs/05-domain-model.md` (`user_settings` in the diagram, `personalContext` and the save rule), `docs/06-runtime-view.md` ("Load personal context" step in the chat message flow), `docs/09-glossary.md` (general chat, personal context) updated; `npx prettier --check docs` → Passed.
- T5 service (AC-20, AC-21, AC-23, AC-26, AC-28, AC-29, AC-32, AC-34) — `npx vitest run src/personal-context` in `packages/shared` → Passed (16 tests): auxiliary model (later replaced by the strong auxiliary model, see the entry below) with the federal state's API key; current text and chats in the prompt, newest chat first; 90 days passed as `startedAfter`; the 20,000 character limit is in both prompts; no retry within the limit, exactly one shortening retry, `PersonalContextTooLongError` when still too long (no third call); code fence removed; never calls `dbUpsertUserSettings` or `dbInsertConversationUsage`; feature toggle off, used-up budget and "no chats and blank text" reject without a model call and without counting; generation from the text alone when there are no chats; metric once `success` (also after the retry), once `error` for a model error or too long output; character budget keeps the newest chats and cuts only the newest one.
- T5 DB query (AC-20, AC-22) — `pnpm e2e e2e/tests/api/db/personal-context-source.api.test.ts --project="api test"` against the local Postgres → Passed. Returns only own user messages of general and assistant chats started within 90 days, newest chat first, in message order; excludes a chat started 91 days ago with recent messages, the help assistant, character, learning scenario, image generation, deleted chats, deleted messages, assistant answers and other users. Removing the help assistant filter made the test fail, so it detects the filters.
- T5 action and UI (AC-1 button, AC-8, AC-19, AC-24, AC-25, AC-27 to AC-31) — `npx vitest run "src/app/(authed)/(chat-bot)/actions.test.ts" src/components/settings` in `apps/chat-bot` → Passed (6 + 14 tests): the action passes the logged-in user and current text, returns `PersonalContextNoSourceError` and `TokenPointsExceededError` by name, rejects text over 20,000 characters; loading state (`aria-busy`, button and field disabled) and reset afterwards; success replaces the text, saves it without changing the context toggle and shows "Persönlicher Kontext wurde generiert"; toasts `generate-no-chats`, `rate-limit-error`, `generic-error` (too long, unexpected) keep the text; a result after closing the dialog is not saved (removing the guard made this test fail).
- T5 e2e — `pnpm e2e e2e/tests/settings/personal-context.test.ts -g "generates" --project=chromium` → Passed with the local auxiliary model (GPT-5 nano; the strong auxiliary model fell back to it locally): button and field disabled while running, toast shown, text replaced, toggle unchanged, saved after reload. Stored result: "- Ich unterrichte an einer Realschule / - Fach Mathematik / - Klassenstufe 6 / - Themenbereich Bruchrechnung", so the existing line was kept. A first run produced placeholder lines ("(Nicht angegeben)"); the prompt now forbids placeholders and comments.
- T5 manual (scripted with Playwright, then deleted) — closing the dialog with Escape while generating: the server action finished (HTTP 200), no success toast, and after reload the field had the text from before → Passed (AC-31). Metric: with `devops/docker/monitoring.yml` and `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` set, Prometheus had `personal_context_generation_total{job="ais-chat-app", status="success"} 2` (one normal and one closed-dialog generation, AC-34), and the Grafana query `sum by (status) (personal_context_generation_total)` returned `{status="success"} 2`. The attributes contain no user data.
- T5 quality gates — `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0), `pnpm test` (0; ai-core 335, shared 843, app 646) → Passed.
- T6 — new `docs/concepts/personal-context.md` (storage and save rule, use in the general chat, generation flow, costs, metric, SQL for the active-teacher count) linked in `docs/concepts/README.md`; `docs/concepts/observability.md` lists `personal_context_generation_total` and notes DB-derived counts; `docs/06-runtime-view.md` has a "Personal Context Generation" sequence. The SQL from the concept doc ran against the local App DB without error (no active teacher at that point; a grouped check returned `DE-TEST`, `isEnabled = false`, 1 row). `npx prettier --check docs` → Passed.

- T7 unit (AC-7, AC-11 to AC-13, AC-35 to AC-37, access control) — `npx vitest run src/users/user-settings-service.test.ts` in `packages/shared` → Passed (19): `updateUserSettings` writes the personal context with the other settings, rejects it with `ForbiddenError` when the feature toggle is missing or off, saves the other settings without it and keeps the stored text. `npx vitest run src/components/settings "src/app/(authed)/(chat-bot)/actions.test.ts"` in `apps/chat-bot` → Passed (21 + 6): a general setting is saved without closing, together with the personal context; without the feature toggle `personalContext` is not sent; one save status with and without the feature toggle and in both sections; no toast on close after saving; an earlier save error is not shown after reopening; toggle, blur, close, generation and their failure cases on `updateUserSettingsAction`; the action passes the feature toggles and rejects too long text.
- T7 quality gates — `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0) → Passed. `pnpm test`: the first two runs failed with timeouts in files not touched by T7 (8 and then 1 `Test timed out in 5000ms`, e.g. `jsxgraph-board.test.ts`); the failed files pass on their own (83 tests), and a third full run → Passed (exit 0).
- T7 e2e — `pnpm e2e e2e/tests/settings/ e2e/tests/api/db/personal-context-source.api.test.ts --project=chromium --project=firefox --project="api test"` → Passed (9). Not run: manual check of the save status in the dialog header on mobile and desktop.

### Acceptance check (@test, final state)

Commands on the final state: `pnpm format`, `pnpm lint`, `pnpm check-types`, `pnpm test` → all exit 0 (app 646, shared 843, ai-core 335, admin 13). `pnpm e2e e2e/tests/settings/ e2e/tests/api/db/personal-context-source.api.test.ts e2e/tests/assistant/create-assistant.test.ts e2e/tests/character/create-character-chat.test.ts --project=chromium --project=firefox --project="api test"` → 23 passed (feature tests in Chromium and Firefox, assistant and character chats as regression). "Manual" below means a temporary Playwright script against the local stack, deleted afterwards.

- AC-1 → Passed: e2e (navigation, section, toggle, field, button); component test.
- AC-2 → Passed: manual: feature toggle off for `DE-TEST` in the DB, new login → no navigation entry and no field; a word stored in the active personal context did not appear in the chat answer; after switching the toggle back on, the stored text was shown again. Unit: `getPersonalContextForChat` and `updatePersonalContext` reject when the toggle is off. Admin: manual: "Persönlichen Kontext aktivieren" is shown, unchecking and saving wrote `false`, checking again wrote `true`.
- AC-3 → Passed: manual: both sentences shown, "nicht" in `<strong>`.
- AC-4 → Passed: unit (no stored value → off and empty); component test (toggle off for a new teacher).
- AC-5 → Passed: unit (`getPersonalContextForChat` with toggle off); e2e (after switching off, a new chat doesn't know the word).
- AC-6 → Passed: manual: toggle off, reload → text shown again; toggle on → the word appears in the next chat answer.
- AC-7 → Passed: component test (saves without closing); e2e ("Gespeichert" after switching).
- AC-8 → Passed: manual: with the toggle off, editing and generating worked and the toggle stayed off; component test (generation doesn't change the toggle).
- AC-9 → Passed: manual: 20,000 characters, typing more doesn't change the value, counter "20000/20000" and "Der persönliche Kontext darf maximal 20.000 Zeichen lang sein." shown; unit and action tests reject 20,001 characters on the server.
- AC-10 → Passed: manual: placeholder matches the spec exactly; component test.
- AC-11 → Passed: component test (save on blur, nothing saved while typing); e2e (saved, survives reload).
- AC-12 → Passed: component test (failed save keeps the text, provider not updated).
- AC-13 → Passed: component tests (save on close; failed save closes the dialog and shows `settings.toasts.save-error`).
- AC-14 → Passed: e2e (word from the personal context in the answer); unit (system prompt contains the section).
- AC-15 → Passed: unit (loaded for every message, second message without it after the change); e2e (switching off applies to the next chat).
- AC-16 → Passed: unit (empty and whitespace-only text → not used).
- AC-17 → Passed: unit (not loaded for assistant, character, learning scenario; not in the prompt for assistant, help assistant, character, learning scenario).
- AC-18 → Passed (code check): the only callers of `getPersonalContextForChat` and `constructChatSystemPrompt` are `chat-service.ts` and `system-prompt.ts`; `character-chat-service.ts`, `learning-scenario-chat-service.ts`, `shared-chat/*` and image generation reference neither (`grep` → 0 matches). Not covered by an automated test.
- AC-19 → Passed: manual: tooltip text matches the spec.
- AC-20 → Passed: DB test (90 days by start date, chat started 91 days ago with recent messages excluded, all user messages of a chat); unit (`startedAfter`).
- AC-21 → Passed partly: unit (newest chats first, character budget drops older chats); e2e stored result kept the existing line. Whether the model keeps the text depends on the model; checked once with GPT-5 nano.
- AC-22 → Passed: DB test (help assistant, character, learning scenario, image generation, deleted chats, assistant answers, other users excluded). Shared chats are stored in `shared_chat_conversation`, which the query doesn't read.
- AC-23 → Passed partly: the prompt forbids these contents; checked once with GPT-5 nano (result had only teaching facts). Model-dependent, no automated guarantee.
- AC-24 → Passed: component test; e2e (button and field disabled).
- AC-25 → Passed: component test; e2e (text replaced, toast, saved after reload).
- AC-26 → Passed: unit (limit in the prompt, one retry, error without a third call); component test (`generic-error`, text unchanged).
- AC-27 → Passed: manual: generated text edited and saved, then deleted and saved, both after reload.
- AC-28 → Passed: unit (no model call); component test (toast "Keine aktiven Chats in den letzten 90 Tagen gefunden", text unchanged).
- AC-29 → Passed: unit (no model call); component test (`rate-limit-error`).
- AC-30 → Passed: component test (`generic-error`, button and field enabled again).
- AC-31 → Passed: manual (dialog closed while generating, server finished with HTTP 200, text unchanged after reload); component test. Cancelling is not possible with server actions, which the spec allows.
- AC-32 → Passed: manual: one generation → teacher's used budget unchanged (16.22536002 before and after), no new `conversation_usage_tracking` row (27 before and after), one new `completion_usage_tracking` row on the federal state's API key for the model used then (`c75d6662-…`, the auxiliary model GPT-5 nano, before the switch to the strong auxiliary model).
- AC-33 → Passed (code check): the personal context is part of the system prompt of the normal chat request, which is billed as before; no separate code.
- AC-34 → Passed: unit (counted once, success after retry, error for model error and too long output, not counted without a model call); manual: Prometheus and Grafana showed `personal_context_generation_total{status="success"} 2` after a normal and a closed-dialog generation. Cancelling before the model responds can't happen with server actions, so that branch doesn't apply. "Saving fails, still success" holds because the server never saves; not covered by a separate test.
- Accessibility → Passed: manual axe scan (WCAG 2.0/2.1 A and AA, without `color-contrast` as in `accessibility.test.ts`) of the dialog on desktop and mobile, both sections → 0 violations. Keyboard and mobile check: see T2.

Not proven by automated checks: AC-18 and AC-33 (code checks only), the content quality in AC-21 and AC-23 (model-dependent).

### Follow-up changes after @test

- Save while typing removed (decision: same as entity edit forms). `npx vitest run src/components/settings` → Passed (15); the new test "does not save while typing, only when the field loses focus" failed with a 1-second save timer put back in, so it detects the behavior. AC-11 wording aligned.
- LLM prompts in English: generation and shortening prompts (`packages/shared/src/personal-context/prompt.ts`) and the personal context section of the general chat prompt (`apps/chat-bot/src/app/api/chat/system-prompt.ts`). `npx vitest run src/personal-context` (shared) → Passed (16), `npx vitest run src/app/api/chat/system-prompt.test.ts src/components/settings` (app) → Passed (21). `pnpm e2e e2e/tests/settings/ --project=chromium` → Passed (4) with GPT-5 nano: the chat still uses the personal context, and the generated text is still German ("- Ich unterrichte Mathematik / - Klasse 6 (Bruchrechnung) / - Schulform: Realschule").

### Review follow-up

- R1 (feature toggle changes reach logged-in teachers only at the next login): accepted and documented (Decisions, Data model, AC-2, Risks, rollout note in the Plan). The toggle is a temporary guard and will be removed after the feature is tested. No code change.
- R2: `{ tag: '@smoke' }` added to the three tests in `e2e/tests/settings/personal-context.test.ts` and the test in `e2e/tests/api/db/personal-context-source.api.test.ts`.
- O2: `useSettingsAutosave` and `usePersonalContextGeneration` moved from `settings-dialog.tsx` (331 → 220 lines) into `components/settings/use-settings-autosave.ts` and `use-personal-context-generation.ts`. `npx vitest run src/components/settings "src/app/(authed)/(chat-bot)/actions.test.ts"` → Passed (27); removing the closed-dialog guard in the new hook made "does not save a result that arrives after the dialog was closed" fail.
- Final gates — `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0), `pnpm db:check` (0), `pnpm test` (0; app 653, shared 843, ai-core 335, admin 13) → Passed. E2E as in T7 → Passed (9, Chromium, Firefox, api test).
- Not confirmed: a run that accidentally included the whole Chromium suite (338 tests, stopped after 97) had failures in school sharing, plot, document generation and link tests. These areas are not touched by this change and the failures were not investigated; CI runs them on the PR.
- After rebasing on `origin/main` (`52b94065e`; one glossary table conflict resolved by keeping both new rows): `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0), `pnpm db:check` (0) → Passed. `pnpm test`: the first run timed out in `character-chat-service.test.ts` and `learning-scenario-chat-service.test.ts` (5 s, as in T1, not touched); both pass on their own (6 tests), and `pnpm test` in `apps/chat-bot` → Passed (726); shared 845, ai-core 339, admin 18 passed. E2E settings, DB query (Chromium, Firefox, api test) → Passed (9).
- T8 (Copilot review; AC-2, AC-13, AC-25, AC-31, AC-38, AC-39, privacy) →
  - `npx vitest run src/components/settings` in `apps/chat-bot` → Passed (24): the section depends only on the session value from `UserSettingsProvider` (the database toggle is mocked as on); no `personalContext` is sent for a change of another setting when none was loaded; it is sent once changed; a result after unmount is dropped; `content` is sent. Removing the unmount cleanup, or putting the default back into the draft, each made one test fail.
  - `npx vitest run "src/app/(authed)/(chat-bot)/actions.test.ts"` → Passed (8): `content` is passed on; without the required training the action returns `ForbiddenError` and doesn't generate; with completed training it generates.
  - `npx vitest run src/app/api/chat/chat-service.test.ts` → Passed (28): when loading the personal context fails, no tools are built and the agent loop doesn't start; this test failed with the previous order.
  - `npx vitest run src/personal-context` in `packages/shared` → Passed (23): empty, whitespace-only, empty code block and incomplete responses are rejected (first call and shortening retry) and counted as `error`; a complete response is accepted. Without the check, 6 tests failed.
  - `npx vitest run src/chat/providers/bifrost.test.ts` in `packages/ai-core` → Passed (11): `isIncomplete` is `true` for `status: 'incomplete'` and not set otherwise.
  - `npx vitest run src/sentry/scrub.test.ts` in `packages/shared-core` → Passed (5): the personal context in a settings save body and in a generation body (`content`) is redacted.
  - E2E: `pnpm e2e e2e/tests/settings/ e2e/tests/api/db/personal-context-source.api.test.ts --project=chromium --project=firefox --project="api test"` → Passed (9). Setup: a VS Code process held the admin port, so `pnpm dev:ports` assigned new ports.
  - Gates: `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0), `pnpm test` (0; app 732, shared 852, ai-core 341, shared-core 13, admin 18) → Passed.
- CI `check_types` failed on the PR because `main` itself fails since TD-1866 (#1929): `ToolDefinition.parameters` became a union, so `generate-image-tool.test.ts:57` (from TD-1833) reads `properties` from `unknown`. Rebased on `origin/main` (`4a1eb5659`) and cast the parameters in that test the same way as `jsxgraph-tool.test.ts`. `pnpm check-types` → Passed (0); `pnpm format` (0), `pnpm lint` (0); `npx vitest run src/app/api/chat/tools/generate-image-tool.test.ts` → Passed (9). `pnpm test`: one timeout in `jsxgraph-board.test.ts` (5 s, file unchanged by this PR) in two runs on this machine; the file passes on its own (8 tests); shared 852, ai-core 342, api 68 passed.

### Manual test follow-up

- Focus on open: the dialog focuses the active navigation entry (`onOpenAutoFocus`) instead of the save status. Browser: after opening, `document.activeElement` was `settings-navigation-general`. Component test "focuses the active navigation entry" → Passed; it failed without the change.
- Fixed height: with the feature toggle on, the dialog has `h-[min(48rem,85vh)]`. Browser (715×918): 768 px in "Allgemein", "Persönlicher Kontext" and back, the section fits without scrolling. Component test "keeps the dialog height when switching sections" → Passed; it failed without the change.
- Button alignment: the icon is `size-4` and moved down 1 px (`translate-y-px`), because Barlow's glyphs sit low in their line box. Browser: icon center 328 px, text ink center 329 px (before: 327 / 329). Checked by screenshot; not covered by a test.
- The component test "does not show the error of an earlier save after reopening the dialog" now waits for both save status phases (saving, then error); with the focus moved to the navigation it needed one more timer step.
- `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0); `pnpm test` in `apps/chat-bot`: 733 passed, 1 timeout in `jsxgraph-board.test.ts` (unchanged file, passes on its own); `pnpm e2e e2e/tests/settings/ --project=chromium --project=firefox` → Passed (8).

### Generation prompt follow-up

- Issue from the manual test: a generated context contained the prompt's own rules ("Keine neuen Lernziele ... hinzuzufügen", "Bundesland: nicht festgelegt"). Prompt rewritten as prose (`packages/shared/src/personal-context/prompt.ts`). Checked with a temporary script that called `generatePersonalContext` 15 times for the local test teacher (35 general and assistant chats, mostly test commands; GPT-5 nano), without saving:
  - Empty text, 5 runs: no rule lines; 2 runs still had meta comments, e.g. "(Schultyp und Bundesland ... nicht ausdrücklich genannt)".
  - Stored text with the 5 rule lines, 5 runs: the rule lines were kept, as specified (AC-21).
  - Stored text without the 5 rule lines (standing in for the manual cleanup), after adding "keep every line word for word", "lasting facts, never 'Die Chats zeigen ...'" and "nothing that the current text already says": 5 runs kept all 7 lines and contained no rules, placeholders or meta comments; 2 returned the text unchanged, 3 added 7–13 lines that mostly rephrase existing ones.
  - `npx vitest run src/personal-context` in `packages/shared` → Passed (23).
- Switched the generation to the strong auxiliary model (`getStrongAuxiliaryModel`), including the shortening retry (AC-32). `npx vitest run src/personal-context` in `packages/shared` → Passed (23); the test checks that the strong auxiliary model of the federal state is used. Not run: an output check with the strong model. Locally, GPT-5.5 is not assigned to the `DE-TEST` API key, so `getStrongAuxiliaryModel` falls back to GPT-5 nano; the 5 runs done after the switch therefore still used GPT-5 nano and don't count. The output is to be checked in the manual test or on staging.

### Split PR: settings autosave

- Contents: one draft and one save path (`useSettingsAutosave`, `updateUserSettingsAction`) for the existing "Allgemein" settings, one save status in the dialog header, no success toast on close, `general-settings-section.tsx`. No navigation and no personal context yet.
- `npx vitest run src/components/settings` in `apps/chat-bot` → Passed (6): a changed setting is saved without closing and updates the provider; one save status; no toast after everything was saved; a failed save keeps the change; an earlier save error is not shown after reopening; a failed save on close closes the dialog and shows `settings.toasts.save-error`.
- `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0) → Passed. `pnpm test`: the first run had 3 timeouts (5 s) in `character-chat-service.test.ts`, `learning-scenario-chat-service.test.ts` and `web-search-tool.test.ts` (unchanged files; they pass on their own, 19 tests); `pnpm test` in `apps/chat-bot` again → Passed (694); shared 810, ai-core 340, admin 18.
- `pnpm e2e e2e/tests/settings/ --project=chromium --project=firefox` → Passed (2).

### Split PR: personal context in settings and chat

- Contents: feature toggle (incl. the admin checkbox), `personalContext` in the user settings, the session toggle in `UserSettingsProvider`, navigation and the "Persönlicher Kontext" section without "Kontext generieren", the personal context in the general chat's system prompt, docs (domain model, chat flow, glossary). No generation code.
- `npx vitest run src/components/settings` in `apps/chat-bot` → Passed (18); `npx vitest run "src/app/(authed)/(chat-bot)/actions.test.ts"` → Passed (2).
- `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0) → Passed. `pnpm test`: timeouts (5 s) in `character-chat-service.test.ts`, `learning-scenario-chat-service.test.ts` and `jsxgraph-board.test.ts` in two runs (unchanged files; they pass on their own, 14 tests); app 719, shared 829, ai-core 340, admin 18 passed.
- `pnpm e2e e2e/tests/settings/ --project=chromium --project=firefox` → Passed (6). Not confirmed: a run that accidentally included the whole suite (via the `isolated` project's dependencies) had failures in sharing, templates, AI activity and file upload tests, which this PR doesn't touch; not investigated, CI runs them.

### Split PR: personal context generation

- Contents: everything else of #1957 except the chore split into #1968: generation service, prompt, chat source query, empty and incomplete responses (`ai-core`), strong auxiliary model, metric, server action with the training check, "Kontext generieren" with loading state, toasts and dropping late results, Sentry scrubber test, generation docs. Apart from the spec, the code equals the final state of #1957 without the files of #1968.
- `pnpm format` (0), `pnpm lint` (0), `pnpm check-types` (0), `pnpm test` (0; app 734, shared 852, ai-core 342, shared-core 13, admin 18) → Passed.
- `pnpm e2e e2e/tests/settings/ e2e/tests/api/db/personal-context-source.api.test.ts --project=chromium --project=firefox --project="api test"`: 7 passed, 1 failed, 1 not run. Firefox "uses the personal context in the general chat only while it is enabled" failed because the local real model (GPT-5 nano) refused to answer ("Es tut mir leid, dabei kann ich nicht helfen.") instead of naming the word; the serial mode then skipped the next test. `pnpm e2e e2e/tests/settings/ --project=firefox` again → Passed (4). In CI the chat model is the mock LLM, which doesn't refuse.
