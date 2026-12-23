# Personal Context

Teachers store free text about themselves and their preferences in the settings dialog ("Persönlicher Kontext"). The general chat adds it to its system prompt. Spec: [specs/personal-context.md](../../specs/personal-context.md).

## Storage and saving

- Stored in the App DB table `user_settings`, key `personalContext: { isEnabled, content }` in the `settings` JSON (`personalContextSchema` in `packages/shared/src/db/schema.ts`, at most 20,000 characters). No stored value means off and empty.
- Enabled per federal state with the feature toggle `isPersonalContextEnabled`. Without it the settings dialog shows no section and the chat ignores stored text.
- `dbUpsertUserSettings` merges the JSON only at the top level, so `personalContext` is always written as a whole. It is saved with the other user settings by `updateUserSettings` (`updateUserSettingsAction`), which rejects a `personalContext` with `ForbiddenError` when the feature toggle is off.
- The settings dialog keeps one draft of all user settings and autosaves it with `useFormAutosave`: switches and selects on change, the text field when it loses focus, and pending changes on close, like the entity edit forms. One save status is shown in the dialog header; closing shows a toast only when saving fails. Without the feature toggle the draft doesn't contain `personalContext`. Each save returns all user settings and updates `UserSettingsProvider`.

## Use in the general chat

`sendChatMessage` calls `getPersonalContextForChat` for every message, but only without character, learning scenario or assistant (the help assistant is an assistant). It returns the trimmed text only if the feature toggle and the context toggle are on and the text isn't blank. `constructChatSystemPrompt` adds it in `constructAisChatSystemPrompt` only. Shared chats and image generation use other code paths and never see it.

## Generation

`generatePersonalContextAction` calls `generatePersonalContext` (`packages/shared/src/personal-context/`):

1. Checks the feature toggle and the teacher's budget (`TokenPointsExceededError`). The budget check stays although the generation is not billed to the teacher yet.
2. Reads the teacher's own messages with `dbGetUserMessagesForPersonalContext`: general chats and assistant chats **started** in the last 90 days, without the help assistant, characters, learning scenarios, image generation, deleted chats and messages, and without assistant answers. Newest chat first. The query first reads the size of each chat's messages without their text, and then loads the messages of only as many newest chats as the character budget needs, so older chats are never transferred.
3. No chats and blank text: `PersonalContextNoSourceError`, no model call.
4. Keeps the newest chats within a character budget (`PERSONAL_CONTEXT_SOURCE_CHARACTER_BUDGET`) and drops older chats as a whole.
5. Calls the federal state's strong auxiliary model with `generateTextWithBilling`. The prompt keeps the current text unless chats clearly contradict it and contains the 20,000 character limit. If the output is too long, one shortening call follows; if still too long, `PersonalContextTooLongError`.
6. Returns the suggestion. It is never saved by the server.

The client replaces the field with the suggestion and saves it with the normal autosave. Server actions can't be cancelled, so a generation always finishes; if the dialog was closed meanwhile, the client drops the result and nothing is saved.

Costs are billed to the federal state's API key (API DB) like the chat title generation, but no `conversation_usage_tracking` row is written, so they don't count against the teacher's budget.

## Monitoring

- `personal_context_generation_total{status="success"|"error"}` (`packages/shared/src/personal-context/personal-context-meter.ts`) counts each generation that called the model once, by the result of the generation, not of saving.
- The number of teachers with an active personal context per federal state is not a metric. A dashboard reads it from the App DB, e.g.:

```sql
select u.federal_state_id, count(*)
from user_settings s
join user_entity u on u.id = s.user_id
where (s.settings -> 'personalContext' ->> 'isEnabled')::boolean
group by u.federal_state_id;
```
