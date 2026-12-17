# Personal Context for Teachers

## Objective

Teachers want to store personal information about their teaching situation, subjects, grade levels, and preferred ways of working so that the general chat can tailor its responses accordingly. Currently, the settings do not provide personal context. This feature supports manual editing and explicitly requested AI generation based on the teacher's own recent chat history.

## Scope

- In scope: A personal context settings section labeled "Persönlicher Kontext", activation, free text with autosave and save status, AI generation incorporating existing input, use in general chat, budget charges, and two aggregated Grafana metrics.
- Out of scope: Preview, accept, or discard dialogs; an additional AI status indicator on the field; automatic generation without a user action; personal context in assistant, character, learning scenario, or help chats; other users' conversations or shared student conversations as generation sources.
- Out of scope: Inferring preferred assistants, characters, learning scenarios, learning objectives, or similar specific preferences; usage statistics such as online frequency or how and how often the product is used in class.
- Out of scope: Changes to other settings, existing chat retention periods, or federal-state-specific model configurations.

## Acceptance criteria

### Settings and storage

- AC-1: When a teacher opens the settings, the "Persönlicher Kontext" section is accessible and includes a toggle to enable or disable it. The attached screenshots are the visual reference for the section and its loading state.
- AC-2: If a teacher has not yet saved a personal context setting, the toggle is disabled by default.
- AC-3: When a teacher opens the section, a large multiline free-text field is available for personal information and preferences.
- AC-4: When the free-text field is empty, it displays a placeholder with examples of subjects, school type, grade levels, task formats, and response style.
- AC-5: When a teacher enters up to 20,000 characters, the complete text can be saved.
- AC-6: If an input would exceed 20,000 characters, the limit violation is clearly indicated and the overlength text is not saved.
- AC-7: When a teacher changes valid text, it is saved automatically without an explicit save action or closing the settings, matching the autosave behavior in entity edit mode.
- AC-8: When a teacher changes the toggle, its state is saved automatically without an explicit save action or closing the settings.
- AC-9: While a save operation is in progress, the section displays a visible saving status.
- AC-10: When a save operation completes successfully, the section displays a visible saved status.
- AC-11: If a save operation fails, the section displays a visible error status; the current input remains available for correction or another save attempt and is not shown as saved.
- AC-12: When a teacher reopens the settings, the last successfully saved text and toggle state are displayed.
- AC-13: When a teacher disables personal context, the saved text is retained.
- AC-14: While personal context is disabled, the teacher can still edit and save the text.
- AC-15: When a teacher deletes all content from the field, the empty content is saved automatically.

### Use in chat

- AC-16: When a teacher sends a message in a new general chat with the toggle enabled and nonempty saved text, the current saved personal context is taken into account for the next response.
- AC-17: When a teacher sends a message in an existing general chat with the toggle enabled and nonempty saved text, the current saved personal context is taken into account for the next response.
- AC-18: When a teacher sends a message in a new general chat with the toggle disabled, the saved personal context is not used as additional context for the next response.
- AC-19: When a teacher sends a message in an existing general chat with the toggle disabled, the saved personal context is not used as additional context for the next response.
- AC-20: When a teacher sends a message in a general chat with empty saved text, no personal context is used as additional context for the next response.
- AC-21: When a teacher sends a message in an assistant chat, the saved personal context is not used as additional context for the next response.
- AC-22: When a teacher sends a message in a character chat, the saved personal context is not used as additional context for the next response.
- AC-23: When a teacher sends a message in a learning scenario chat, the saved personal context is not used as additional context for the next response.
- AC-24: When a teacher sends a message in the help chat, the saved personal context is not used as additional context for the next response.
- AC-25: When a teacher changes the text or toggle, previously generated chat responses remain unchanged.

### AI generation

- AC-26: When a teacher opens the section, they can explicitly trigger generation using a button with an AI icon labeled "Kontext generieren", including when the toggle is disabled.
- AC-27: When a teacher triggers generation, historical sources consist exclusively of their own general and assistant chats that are still stored, using messages from the last 90 days; older messages and deleted content are not used.
- AC-28: If historical sources contain information about the teaching situation or general working preferences, the AI generates personal context from that information without inventing new personal facts.
- AC-29: If the field already contains text, the AI incorporates that input into the result; in case of conflicts, explicit existing statements take precedence over information inferred from chats.
- AC-30: If suitable sources contain information of different ages, more recent chats receive greater weight than older chats within the permitted period.
- AC-31: When context is generated, no preferred assistants, characters, learning scenarios, learning objectives, or usage statistics are inferred from the history.
- AC-32: If there is no suitable history within the permitted period, the error toast "Keine aktuellen Chats in den letzten 90 Tagen" appears immediately; no AI call is made and the previous text remains unchanged. Existing manual input alone is not sufficient for generation.
- AC-33: While AI generation is in progress, the button displays a loading state and the free-text field is disabled; another concurrent generation cannot be triggered.
- AC-34: When AI generation succeeds, the generated text is inserted directly into the free-text field and saved automatically, without a preview or acceptance step.
- AC-35: When AI generation succeeds, the toast "Persönlicher Kontext wurde generiert" appears.
- AC-36: When AI generation finishes, the free-text field and generation button are usable again; the teacher can edit or completely delete the result just like manual input.
- AC-37: When context is generated, the toggle state remains unchanged.
- AC-38: If AI generation fails, a clear error toast appears, the previous text remains unchanged, and the free-text field and generation button are usable again.
- AC-39: If the AI result exceeds 20,000 characters or does not contain valid context text, a clear error toast appears, the previous text remains unchanged, and the free-text field and generation button are usable again.
- AC-40: If the teacher's budget is unavailable for generation, a clear error toast about insufficient token volume appears; no AI call is made and the previous text remains unchanged.
- AC-41: If no usable `strong-auxiliary` model is configured for the federal state, a clear error toast about model unavailability appears; no AI call is made and the previous text remains unchanged. There is no silent fallback to a weaker model.
- AC-42: When an AI call is made to generate context, its token costs are charged to the initiating teacher's budget according to the existing billing rules.

### Access, usability, and monitoring

- AC-43: If a person without teacher permissions attempts to manage personal context or trigger generation, access is denied.
- AC-44: If a teacher attempts to read or modify another person's personal context or historical sources, access is denied.
- AC-45: When a teacher uses the section with a keyboard or screen reader, navigation, the toggle, the free-text field, and the generation button are labeled and operable; save states, loading states, and error messages are perceivable.
- AC-46: When a teacher opens the section on a mobile or desktop viewport, the field, text, and controls remain usable without overlapping content.
- AC-47: When a teacher uses the section, all new UI text is provided through the existing German internationalization.
- AC-48: When Grafana is accessed, the current number of enabled personal contexts is available as a current-state count, regardless of active user sessions or whether the saved text is empty.
- AC-49: When a teacher triggers "Kontext generieren", that generation attempt is recorded exactly once in an aggregated metric, including requests rejected because of missing history, budget, or model availability.
- AC-50: When the two new metrics are exported, they contain no user identifiers, personal context text, or chat content.

## Requirements and impact

- **Non-functional requirements:** Personal context and historical sources remain personal data accessible only to the respective teacher (AC-27, AC-43, AC-44). Telemetry must not contain content or user identifiers (AC-50), in accordance with [Observability](../docs/concepts/observability.md). Accessibility, responsive usability, and German translations follow AC-45 through AC-47. No additional numerical performance target has been agreed.
- **Data model:** Text and activation state must be stored persistently per teacher. The affected database is the App/Admin DB in `packages/shared`, which already stores user settings. The API DB is involved through existing model and budget billing, not through new context storage. Tables, columns, and any migration requirements will be determined during planning. The 90-day limit applies to historical sources, not to the lifetime of saved personal context. Existing account deletion and retention rules must be respected; no new retention period is introduced.
- **Interfaces and errors:** The settings dialog, saving user settings, explicit generation, and general chat responses are affected. Error behavior follows AC-6, AC-11, AC-32, and AC-38 through AC-41. If only saving a successfully generated text fails, the result remains in the field and the save error is displayed according to AC-11; the generation toast is not a save confirmation. No new public API or HTTP status code requirement is part of this spec.
- **Access control:** Only authenticated teachers manage their own context and use their own historical sources (AC-43, AC-44). Shared or anonymous student chats do not use the teacher's personal context and are not generation sources.
- **Side effects:** AI calls through the existing AI infrastructure, charges to the teacher's budget (AC-42), success and error toasts, and exclusively the two new metrics in AC-48 through AC-50. No additional usage, activation-event, success, or error metrics are introduced for this feature.
- **Other criteria:** Model availability depends on the federal state; the existing weaker fallback is explicitly disallowed for this feature (AC-41). Personal context is a source of preferences, not a replacement for safety rules or the specific current task. Disabling it removes it as additional context from future AI requests, not retroactively from existing messages or previously influenced responses (AC-18, AC-19, AC-25).
- **Tests:** Future verification must cover defaults, the 20,000-character limit, autosave including failures, reopening, deletion, all chat types, effects starting with the next message, source selection including the 90-day limit and ownership, integration of manual statements, loading states, error cases, model and budget rules, the current-state count, and exactly-once recording of generation attempts. AI content tests check consideration of supplied facts and exclusions rather than identical response wording. Actual implementation verification belongs to the later verification phase.
- **Documentation impact:** During implementation, update the architecture documentation on user settings, context construction, and AI generation referenced in [docs/README.md](../docs/README.md), and the metrics in [Observability](../docs/concepts/observability.md). No changes to `docs/current_architecture/`.

## Decisions

- Personal context is disabled by default; disabling it retains the text. Text and toggle state are saved automatically without redesigning how the other settings are saved.
- The original requirement to review, edit, or discard a suggestion before use was explicitly replaced with direct insertion and autosave. There is no preview, acceptance, or discard step. With the toggle enabled, a successfully saved AI result takes effect starting with the next general chat message, without prior review.
- There is no additional AI status indicator on the field. The explicit "Kontext generieren" action and the specified success toast identify the generation; afterward, the content is ordinary editable free text.
- Text and toggle changes take effect starting with the next message, including in existing general chats. Previously generated responses are not changed.
- Only the teacher's own general and assistant chats provide historical sources. Messages must be from the last 90 days and still stored; this feature does not extend their retention.
- Existing input is incorporated and takes precedence in conflicts; more recent chats receive greater weight. Missing suitable history immediately produces the agreed error toast, even when existing input is present, rather than generating solely from that input.
- Generation charges the teacher's budget and requires a usable federal-state-specific `strong-auxiliary` model. Missing budget or model availability produces an error message; no weaker fallback model is used.
- Grafana receives exclusively the current number of enabled contexts and the number of explicitly triggered generation attempts. The first is a current-state count, not a counter of activation clicks; the second includes rejected attempts, not only AI calls that actually started.

## Open questions

- The draft specifies the Grafana counting rules: an enabled toggle counts even when the field is empty, and generation attempts include immediately rejected requests. These two boundaries require confirmation before team approval.
