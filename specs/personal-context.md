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
  - Autosave with a save status for the personal context.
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
- AC-2: Given the feature toggle is off or missing, the settings dialog shows no "Persönlicher Kontext" section, and the personal context is not used in any chat. Stored personal context is kept.
- AC-3: The section shows below the context toggle the description "Sofern aktiviert, werden die nachfolgenden Informationen in Ihren Chats berücksichtigt. In Chats von Assistenten, Dialogpartnern und Lernszenarien werden die Informationen **nicht** berücksichtigt."

### Context toggle

- AC-4: Given a teacher who has never changed the context toggle, the context toggle is off.
- AC-5: Given the context toggle is off, the personal context is not used in general chats.
- AC-6: Given the context toggle is switched off, the stored free text is kept and is shown again when the teacher opens the section. Switching the context toggle on again uses this text in general chats.
- AC-7: Switching the context toggle is saved automatically, without closing the dialog, and a save status is shown.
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

- AC-11: Changes to the free text are saved automatically while typing, in the same way as in the edit forms of assistants, characters and learning scenarios. A save status is shown.
- AC-12: Given saving fails, the save status shows an error and the entered text stays in the field.
- AC-13: Given the teacher closes the settings dialog with unsaved changes, the dialog closes and the changes are saved. Given this saving fails, the dialog still closes and a toast shows "Die Einstellungen konnten nicht gespeichert werden." (`settings.toasts.save-error`), as for the existing settings.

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
- AC-30: Given the context generation fails for any other reason, the free text stays unchanged and a toast shows the text of `common.generic-error`. The button and the free text field can be used again.

- AC-31: Given the teacher closes the settings dialog while the context generation runs, the context generation is cancelled if the model call can still be aborted. If it can't be aborted, it finishes. In both cases, the free text stays unchanged.

### Model and costs

- AC-32: A context generation, including a shortening retry (AC-26), uses the auxiliary model of the federal state. Its costs are not counted in the teacher's budget and do not appear in the teacher's usage.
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
  - Privacy: The personal context is personal data. Only the teacher can see it in the application. It is not logged, not sent to Sentry, and not part of metric attributes. The generation metric contains no user identifiers.
  - Privacy: Context generation only reads the teacher's own conversations that still exist under the federal state's chat retention.
- **Data model:**
  - App DB: store the free text and the context toggle per user, for example as part of the existing user settings. The plan decides the schema.
  - App DB: a new feature toggle in the federal state's feature toggles.
  - The stored context toggle must be readable from the App DB per user, so that a Grafana dashboard can count teachers with an active personal context per federal state without changes to the application.
  - Deleting the user deletes the personal context with the user settings.
  - The personal context is not deleted by the chat retention.
- **Interfaces and errors:**
  - Changes the settings dialog: navigation, the new section, autosave for this section. The existing "Allgemein" settings keep their current behavior.
  - Changes the system prompt of general chats.
  - New server action(s) to save the personal context and to generate it. Errors are shown as described in AC-12, AC-13, AC-26 and AC-28 to AC-30. The toasts reuse the existing keys `common.rate-limit-error` and `common.generic-error`; only the "no chats" toast needs a new key.
  - No public API changes.
- **Access control:**
  - Only the logged-in user can read, change and generate their own personal context. There is no role check: only teachers can log in, students use shared chats via invite code (AC-18).
  - Context generation reads only the teacher's own conversations.
  - Saving and generation are rejected when the feature toggle is off.
- **Side effects:**
  - Context generation calls the auxiliary model of the federal state through the AI gateway (AC-32). It is not billed to the teacher.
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
  - E2E: toggle and free text are saved automatically and survive reload; generation shows the loading state, replaces the text and shows the toast.
  - Unit tests: the generation counter is not incremented when the model is not called; it is incremented once with success for a valid output, also after a retry, after the dialog was closed and when saving fails; it is incremented once with error for a model error and for output that is still too long; it is not incremented for a generation cancelled before the model returned a response.
  - Manual check: the generation metric appears in local Grafana.
- **Documentation impact:**
  - Update the [architecture docs](../docs/README.md): the domain model (user settings), the chat runtime flow (system prompt) and the glossary (personal context).
  - Update `docs/concepts/observability.md` with the new generation metric.
  - No user guide changes are known.

## Decisions

- No special handling for students. Only teachers can log in; students only use shared chats via invite code, where the personal context is not used.
- The feature is enabled per federal state with a feature toggle, so that rollout and privacy checks can happen per federal state.
- The context toggle is off by default. Switching it off keeps the text.
- Changes apply from the next message on, also in existing general chats. There is no snapshot per chat. Switching off takes effect immediately.
- The personal context is used only in general chats, not in any custom chat, including the help assistant.
- The free text field and the context toggle are saved automatically, unlike the existing settings, which are saved when the dialog closes.
- **Conflict with the story:** the story says the AI suggestion "kann vor der Nutzung geprüft, bearbeitet oder verworfen werden". It was decided that the suggestion replaces the free text without preview and is saved automatically. The teacher can review, edit or delete it afterwards. Reviewing before use is still possible because the context toggle is off by default and generating does not change it.
- The AI origin is made transparent by the info tooltip and the toast. There is no persistent "AI-generated" marker.
- Generation may be used while the context toggle is off, and does not switch it on.
- The basis for context generation is the current free text (weighted strongly) and the teacher's own messages in general chats and assistant chats started in the last 90 days, most recently started first. The 90 days are measured from the start of the chat, not its latest message. Characters, learning scenarios, the help assistant and the LLM's answers are excluded because role play, student tasks or AI text would distort the information about the teacher.
- Context generation uses the auxiliary model of the federal state, not the strong auxiliary model. Its costs are not billed to the teacher's budget, because costs are currently tied to conversations. Billing is a separate ticket. Generation is still blocked when the teacher's budget is used up (AC-29), so the behavior is already in place once billing follows.
- The 20,000 character limit is given to the model. Output that is too long gets exactly one shortening retry; if it is still too long, the generation fails with the generic error. Output is never cut off, so the teacher never gets an incomplete context.
- When there is nothing to generate from, the budget is used up or generation fails, the button stays active and a toast explains the reason. The text stays unchanged.
- Closing the dialog during context generation cancels it in the backend if possible. Otherwise it finishes, but the result is not saved.
- Errors use fixed toasts: `common.rate-limit-error` for a used-up budget, "Keine aktiven Chats in den letzten 90 Tagen gefunden" when there is nothing to generate from, and `common.generic-error` for everything else.
- Monitoring: a counter for context generations (success/failure). The number of teachers with an active personal context per federal state is not a metric: a Grafana dashboard outside the application reads it from the App DB, where the context toggle is stored with the user and the user's federal state. Switching the context toggle is not counted separately. The generation counter only counts generations that called the model, once per generation, by the result of the generation, not of saving. A generation cancelled before the model returned a response is not counted, so cancelling doesn't distort the error rate. The metric has no user identifiers.
