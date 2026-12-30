# TD-1881: Delete chats x days after their last use

## Objective

Teachers lose chats they still work with, because a chat is deleted automatically x days after it was created, no matter how recently it was used. The retention period should start with the last use instead: continuing a chat extends its retention. The number of days (x) is still configured per federal state.

Example with x = 90: a chat was created 100 days ago and last used 5 days ago. Today it is deleted. With this change it is kept for another 85 days.

## Terms

- **Chat:** a conversation of a logged-in user as listed in the sidebar history: general chats, chats with assistants (including the help assistant), characters and learning scenarios, and image generation conversations.
- **Retention period (x):** the federal state's setting "Speicherzeit für Chats" in days.
- **Last use:** the time of the latest message ever added to the chat, by the user or the LLM. For a chat without messages, the time it was created.
- **Cleanup:** the existing scheduled or manually triggered run that deletes expired chats.

## Scope

- In scope:
  - The start of the retention period for all chats, including those that already exist.
  - The description of the setting in the Admin UI and the help assistant's information about the retention period.
- Out of scope:
  - A notice to users before a chat is deleted, or a display of the remaining days.
  - Changing the configured values, the default value or the cleanup schedule.
  - Changing what is removed when a chat is deleted.
  - Shared chats of students. They have their own cleanup.
  - Other texts about chat storage, such as the disclaimers of the federal states and the external privacy notice.
  - The order of the sidebar history, which stays by creation date.
  - The 90-day window of the personal context generation, which stays based on the start of the chat ([personal-context.md](personal-context.md), AC-20).

## Acceptance criteria

### Retention period

- AC-1: Given a chat whose last use is more than x days ago, the next cleanup deletes the chat.
- AC-2: Given a chat that was created more than x days ago and whose last use is less than x days ago, the cleanup keeps the chat.
- AC-3: Given a chat without messages that was created more than x days ago, the next cleanup deletes the chat.
- AC-4: Given a chat without messages that was created less than x days ago, the cleanup keeps the chat.
- AC-5: Given a chat that existed before this change, AC-1 to AC-4 apply to it from the first cleanup after the change, based on its existing messages.

### What counts as use

- AC-6: When the user sends a message in a chat, the retention period starts again, even if generating the answer fails.
- AC-7: When an answer is generated or regenerated in a chat, the retention period starts again.
- AC-8: When regenerating an answer fails after the previous answer was removed, the retention period does not end earlier than before the attempt.
- AC-9: Opening, renaming or downloading a chat does not change when its retention period ends.

### Federal states

- AC-10: Given two users from federal states with different values of x, each user's chats are deleted according to the value of their own federal state.
- AC-11: The configured values of all federal states are the same before and after the change.

### Deletion

- AC-12: When the cleanup deletes a chat, the chat no longer appears in the history and can no longer be opened, the content of its messages is removed, and its files are deleted, as before this change.

### Texts

- AC-13: In the Admin UI, the description of "Speicherzeit für Chats" is "Legt fest, wie viele Tage nach der letzten Nachricht ein Chat gelöscht wird."
- AC-14: The help assistant is told that chats are deleted x days after the last message, with the value of the user's federal state, and that every new message restarts the period. It is no longer told that chats are stored for x days.

## Requirements and impact

- **Non-functional requirements:**
  - Privacy: a chat that is used regularly is kept without an upper limit. This follows from the story ("Das Anlegedatum spielt keine Rolle mehr").
  - Performance: the cleanup must still complete with the production volume of chats and messages.
- **Data model:** App DB only. The last use must be known for every chat, including existing ones. Whether it is derived from the messages or stored is a decision for the plan; stored values would need a backfill (AC-5). The API DB is not affected.
- **Interfaces and errors:** The cleanup route `DELETE /api/v1/admin/delete-conversation`, its response and its errors do not change. In the UI only the texts in AC-13 and AC-14 change.
- **Access control:** Not applicable. Who may trigger the cleanup or change x does not change.
- **Side effects:** Chats are kept longer, so more messages and files are stored. Chats already deleted are not restored.
- **Other criteria:**
  - Users without a federal state have no retention period. As today, the cleanup deletes all of their chats.
  - A change of x applies to all chats of the federal state from the next cleanup, as today.
- **Tests:**
  - Database tests of the cleanup: old chat with a recent message (kept), old chat with only old messages (deleted), chats without messages, two federal states with different values, a user without a federal state, a failed regeneration, and renaming.
  - Verify that messages and files are removed as before (AC-12). The existing e2e test for the route keeps passing.
  - Unit test for the help assistant's system prompt (AC-14).
- **Documentation impact:** Describe the new rule in the "History" entry of [docs/01-introduction-and-goals.md](../docs/01-introduction-and-goals.md). The "Bereinigung" texts in the Admin UI ("nach Ablauf der Aufbewahrungszeit") stay correct.

## Decisions

- A new message counts as use; opening, renaming and downloading do not (story).
- There is no maximum age for a chat (story).
- Answers count as messages too, so regenerating an answer extends the retention period. The story says "eine neue Nachricht im Chat" and does not limit this to the user's messages.
- If a regeneration fails and the original message was deleted, the retention period is not shortened to the timestamp of the message before, because the user was actively using the chat, even if there is no new message in the chat in that case.
- Image generation conversations follow the same rule. They are deleted by the same cleanup today and appear in the same history.
- Only the texts in AC-13 and AC-14 change. The disclaimers of the federal states, including the one for Nordrhein-Westfalen, stay as they are.

## Plan

- [x] T1: Cleanup deletes by last use (AC-1 to AC-12). `dbDeleteOutdatedConversations` in `packages/shared/src/db/functions/conversation.ts` keeps a chat if it has any message (including soft-deleted ones) created within x days. No migration: the last use is derived from `conversation_message.created_at`, so existing chats need no backfill (AC-5), and renaming, opening and downloading change nothing (AC-9). Candidates are limited to chats created more than x days ago, and the existing `conversation_id` index serves the per-chat lookup.
- [x] T2: Texts (AC-13, AC-14) in `FederalStateDetailView.tsx` and `system-prompt.ts`.
- [x] T3: Tests: DB test `e2e/tests/api/db/chat-retention.api.test.ts`, deletion of files in `delete-conversation.api.test.ts`, unit tests in `system-prompt.test.ts`. The DB test is tagged `@smoke` and calls the DB function instead of the cleanup route, because the route also deletes files that are uploaded but not sent yet and would break upload tests running in parallel.
- [x] T4: Documentation: "History" entry in `docs/01-introduction-and-goals.md`.

## Verification

Run with Node 26.15.1 and Postgres 16 with all migrations applied.

- AC-1 to AC-5, AC-8, AC-10, message content of AC-12: `chat-retention.api.test.ts` → Passed. It fails with the previous query and when soft-deleted messages are ignored.
- AC-6, AC-7: covered by the message timestamps in the same test → Passed. Sending and regenerating in the UI was not tested separately.
- AC-9: renaming in the same test → Passed. Opening and downloading only read data (checked in the code).
- AC-11: no migration and no change of configured values (checked in the diff).
- AC-12, files: "should delete the files of an expired chat" in `delete-conversation.api.test.ts` → Passed for the file entries in the database, with a stubbed S3 and the cleanup service called through a minimal test server. Removing the objects from S3 is not covered.
- AC-13: checked in the diff.
- AC-14: `system-prompt.test.ts` → Passed.
- Performance: finding and marking expired chats took about 4.6 s with 300,000 chats and 3 million messages.
- Type checks and Prettier, all unit tests of `packages/shared` and `apps/chat-bot`, and ESLint on the changed areas → Passed.
