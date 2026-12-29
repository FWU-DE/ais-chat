# Image generation in custom chats and shared chats

Follow-up to [Image generation in the chat (TD-1711)](chat-image-generation.md), which is shipped and covers the normal chat only.

## Objective

Teachers can allow image generation in an assistant, a character or a learning scenario and cap how many images may be created in one session of a character or learning scenario. Students in a shared chat and teachers using the custom chat can then create images in the conversation. The costs go to the teacher's budget.

## Terms

This spec uses the terms from the [glossary](../docs/09-glossary.md), the terms from the [TD-1711 spec](chat-image-generation.md#terms) (image generation tool, generated image, reference image, answer, message download, conversation download, generated document) and these:

- **Image generation option:** the setting of an assistant, character or learning scenario that allows image generation in it. The UI label is **Bildgenerierung**.
- **Image limit:** the maximum number of image generation attempts per session of a character or learning scenario, set together with the option. It always has a value, which is 5 for a new character or learning scenario. Assistants have no image limit.
- **Session:** one student's conversation in a shared chat (identified by its `sharedSessionId`, kept in the student's browser), or one conversation of a logged-in teacher with a character or learning scenario.
- **Image generation attempt:** every call of the image generation tool in an answer of a session, whether it succeeds or fails.
- **Owner teacher:** the teacher who shared the shared chat, whose federal state and budget apply to it.
- **Normal chat** and **custom chat** as in the glossary and the TD-1711 spec: a normal chat has no assistant, character or learning scenario. A custom chat is a chat with one of them.

## Scope

- In scope:
  - The image generation option in the editors of assistants, characters and learning scenarios, and the image limit in the editors of characters and learning scenarios.
  - The image generation tool in chats with these custom chats, in shared chats with students and in the chats of logged-in teachers.
  - Enforcing the image limit and informing the LLM about it.
  - Billing to the teacher's budget and to the shared chat's token volume.
  - Display, AI activity, message actions, conversation download and generated documents for generated images in these chats.
  - Copying the option and limit together with the custom chat.
- Out of scope:
  - The normal chat and the image generation page. They keep the behavior from TD-1711.
  - A safety check of the image prompt or the reference images. Shared chats behave as the normal chat does in TD-1711.
  - Showing students how many generated images are left.
  - A limit per student across sessions, or a limit across all sessions of one shared chat.
  - An image limit for assistants.
  - A **Message download** in shared chats. It doesn't exist there today.
  - Choosing a model or style, and more than one image generation per answer.
  - Changes to the budgets and to the token volume of shared chats.

## Acceptance criteria

### Setting in the editor

- AC-1: Given the feature toggle `isImageGenerationEnabled` is `true`, the editor of an assistant, a character and a learning scenario shows the option **Bildgenerierung**, switched off by default.
- AC-2: Given the feature toggle is `false` or missing, the editors of an assistant, a character and a learning scenario show neither the option nor the image limit.
- AC-3: Given the option is switched on, the editor of a character and a learning scenario shows the required field for the image limit. The field contains the stored limit, which is 5 for a new character or learning scenario. The label states that the limit applies per session, also in the own chat of the teacher. The editor of an assistant never shows the field.
- AC-4: Given the option is switched on, the image limit must be a whole number of at least 1. Otherwise saving fails, the editor shows a validation message at the field, and nothing is saved. An empty field counts as invalid. Switching the option off keeps the stored limit. If the field is invalid at that moment, the editor resets it to the last valid limit, or to 5 if there is none, so that switching the option off can be saved.
- AC-5: After the release, every existing assistant, character and learning scenario has the option switched off.
- AC-6: Duplicating an assistant, a character or a learning scenario, or taking one over from a school, community or official template, copies the option and the image limit.

### Availability

- AC-7: Given the feature toggle is `true`, the federal state has an image model, and the option is switched on, the image generation tool is offered to the LLM in the chat with that custom chat. This holds for a student in a shared chat and for a logged-in teacher. In a shared chat, the federal state is the one of the owner teacher.
- AC-8: Given the option is switched off, the image generation tool is not offered to the LLM. The chat works as before, and asking for an image creates no generated image.
- AC-9: Given the feature toggle is `false` or missing, the image generation tool is not offered to the LLM, even if the option is switched on. The chat works as before, and asking for an image creates no generated image.
- AC-10: Given the federal state has no image model, the image generation tool is not offered to the LLM, even if the option is switched on. The chat works as before, and asking for an image creates no generated image.
- AC-11: Changing the option, the image limit or the feature toggle applies from the next message on, including in sessions that are already running.

### Image limit

- AC-12: Given a character or learning scenario, the image limit is `n` and the session has fewer than `n` image generation attempts, the image generation tool is offered to the LLM.
- AC-13: Given a character or learning scenario, the image limit is `n` and the session has `n` image generation attempts, the image generation tool is not offered to the LLM. The LLM is told that the limit for this session is used up. Asking for an image creates no generated image.
- AC-14: Given an assistant, the number of image generation attempts is not capped. Each answer still allows one generated image at most (TD-1711 AC-13).
- AC-15: Image generation attempts are counted per session. A new session starts with zero attempts, and sessions don't affect each other. In the chat of a logged-in teacher with a character or learning scenario, the conversation is the session and the image limit applies as in a shared chat (AC-12, AC-13, AC-18). In the chat with an assistant, the image limit has no effect.
- AC-16: Given an answer is regenerated, the attempts in the replaced answer no longer count, and the regenerated answer can use one attempt. This holds in a shared chat and in the chat of a logged-in teacher.
- AC-17: Given the teacher changes the image limit, the attempts already counted stay. A limit below the number of attempts means the image generation tool is not offered.
- AC-18: Given a character or learning scenario, the image limit is `n` and the session has `k` attempts with `k` below `n`, the LLM is told that `n - k` image generations are left in this session.
- AC-19: Given the feature toggle is `true` and the option is switched off, the LLM is told that images cannot be created in this chat. This differs from AC-13, where the LLM is told that the limit is used up. Given the feature toggle is `false` or missing, the LLM gets no information about image generation.

### Generation and display

- AC-20: Where the image generation tool is offered, generating images, showing them in the answer, the aspect ratio, the one-generation-per-answer rule and failure handling behave as in TD-1711 AC-5 to AC-14.
- AC-21: In a shared chat, the reference images are the images of the student's session, up to 4 per call. Images attached by the teacher to the custom chat are not reference images. A call with a file ID from another session or from another source fails. Nothing is created and nothing is charged. In the chat of a logged-in teacher, the reference images are the images of the conversation (TD-1711 AC-16), and images attached to the custom chat are not reference images either.
- AC-22: In the chat of a logged-in teacher and in a shared chat, a generated image has the fullscreen view with the AI-label switch, with the behavior of the [fullscreen spec](image-fullscreen.md) (AC-1, AC-5, AC-7 to AC-18). In a shared chat, the fullscreen view loads the image through the access scoped to the session (AC-25).
- AC-23: In a shared chat, the AI-label choice of a generated image applies to this image in the open page only, as in the normal chat. After a reload every generated image has the AI label again.
- AC-24: In a chat where the image generation tool is offered, including a shared chat, the AI activity shows a "Bild generiert" step as in TD-1711 AC-18 and AC-19, also after a page reload.
- AC-25: A generated image of a shared chat can only be loaded in the session it was created in. Other sessions and the public get no access.

### Message actions and exports

- AC-26: For an answer with a generated image in these chats, **Copy**, **Message download**, **Regenerate** and **Read aloud** behave as in TD-1711 AC-23 to AC-26. They use the current AI-label choice of each image, as in the fullscreen spec (AC-14). There is no **Message download** in a shared chat.
- AC-27: In these chats, **Conversation download** and generated documents embed generated images as in TD-1711 AC-27 and AC-28.

### Costs

- AC-28: A successful image generation is charged to the federal state's API key of the owner teacher in a shared chat, or of the logged-in teacher otherwise. It is counted in that teacher's budget and shows up in the teacher's usage.
- AC-29: In a shared chat, a successful image generation is also counted in the token volume of that shared chat.
- AC-30: When the image provider returns an error or times out, or the call fails validation (TD-1711 AC-13, AC-17 or AC-21 here), nothing is charged. The call still counts as an image generation attempt (AC-12 and AC-13).
- AC-31: The budget and the token volume of the shared chat are checked only before and after the agent loop, as today. A generated image may take them slightly over the limit. If either is already used up before the request, the chat responds as it does today.

## Requirements and impact

- **Non-functional requirements:**
  - The option and the limit field are reachable by keyboard and have accessible labels and validation messages. All new UI text is in `de.json`.
  - Strings that students see in a shared chat in another language (the "Bild generiert" step, the fallback alt text and the AI marker) exist in each language that shared chats support.
  - Generated images of shared chats are reachable only through short-lived signed URLs or routes scoped to the session. They are never public (AC-25).
  - Generated images of shared chats are deleted with the shared chat's other data and files.
- **Data model:**
  - **App DB.** Assistants, characters and learning scenarios store the option. Characters and learning scenarios also store the limit as a column that is `NOT NULL`. The default of 5 is set in the code when a character or learning scenario is created, not in the database, so changing the default needs no migration. The migration gives existing rows the value 5 once.
  - No new data stores the number of image generation attempts. It follows from the image generation tool calls stored with the answers of the session (AC-15, AC-16).
  - Generated images of shared chats are stored as session files and are not tied to a logged-in user.
  - Usage goes to the existing usage tables of the App DB and the existing image usage tracking table of the API DB. A migration is needed. Schema design is left to the plan.
- **Interfaces and errors:**
  - Changes the editors of assistants, characters and learning scenarios, the chat of a logged-in teacher with these custom chats, the shared chat and its AI activity.
  - No public API changes.
  - Validation errors in the editor: AC-4. Chat errors: as TD-1711 AC-13, AC-14, AC-17 and AC-19, shown by the LLM in the answer.
- **Access control:**
  - Only the owner of an assistant, character or learning scenario can change the option and, for characters and learning scenarios, the limit, as for the other settings.
  - Students can neither change the settings nor influence the limit. They only see images of their own session (AC-21, AC-25).
  - The gate is decided from the owner teacher's settings and federal state each time the tool list is built.
- **Side effects:**
  - An external call to the image provider.
  - Usage is billed and reported through the existing usage events. Shared chats report it as anonymous usage.
- **Other criteria:**
  - TD-1711 AC-3 (no tool in a custom chat) stays true for custom chats with the option switched off. AC-7 replaces it for custom chats with the option switched on.
  - Teachers using a custom chat in their own chat get the same behavior as students.
- **Existing code to extend:** the image generation tool builder and its once-per-answer rule, the tool list built for chats, the chat services for assistants, characters and learning scenarios, the shared-chat file and conversation services, and the editors of these custom chats.
- **Tests:** availability for each combination of toggle, option and image model (AC-7 to AC-10); the limit with and without regeneration, counted from the full stored answers and not from the shortened history (AC-12 to AC-17); information passed to the LLM (AC-13, AC-18, AC-19); validation of the limit, including an empty field (AC-4); access to images from a foreign session and rejection of images attached to the custom chat (AC-21, AC-25); billing and budget behavior for success and failure, also when saving the answer fails (AC-28 to AC-31); unchanged behavior of the normal chat.
- **Documentation impact:** update [Chat image generation](../docs/concepts/chat-image-generation.md) (custom chats, shared chats, limit, session files) and the shared chat parts of the [runtime view](../docs/06-runtime-view.md). Mention in the TD-1711 spec or concept doc that custom chats are now covered by this spec. The scope of the [fullscreen spec](image-fullscreen.md) says generated images only appear in normal chats. Update it to include generated images in custom chats and shared chats. No user guide changes.

## Decisions

- Each image generation attempt counts, successful or failed. The limit is technically enforced by not offering the tool once it is used up, not by a prompt instruction.
- Characters and learning scenarios always have a limit, with a default of 5 for new ones. This caps the costs per session in addition to the token volume of the shared chat and the teacher's budget. Existing custom chats have the option off, so the value 5 given to them by the migration has no effect until a teacher switches the option on. Changing the default later changes only new custom chats and needs no data migration.
- The limit applies per session. A student who starts a new session (for example by clearing the browser storage or using another browser) starts with zero attempts. The token volume of the shared chat still caps the total costs.
- Attempts are counted from the stored tool calls of the session, without a separate counter. Regenerating deletes the replaced answer, so a regenerated answer gets a new attempt, and a user can get around the limit by regenerating. The token volume of the shared chat and the teacher's budget still cap the costs (AC-16).
- The limit is not enforced atomically. The tool is offered from the attempt count at the start of a request, with no lock per session and no reserved attempt. Parallel requests of one session (two messages, or a regeneration during a running answer) can all see fewer than `n` attempts and exceed the limit by a few attempts. The chat UI sends one request at a time, and the overrun is capped by the token volume of the shared chat and the teacher's budget, so this is accepted (AC-12, AC-13).
- The image limit also applies when the teacher chats with a character or learning scenario in their own chat. The conversation is the session, and regenerating an answer gives a new attempt as in a shared chat (AC-15, AC-16).
- Assistants have the option but no image limit (AC-3, AC-15). The costs go to the budget of the teacher who uses the assistant.
- Shared chats have no **Message download**, so AC-26 doesn't cover it there.
- Prompts and reference images get no additional safety check in shared chats, identical to the normal chat in TD-1711.
- The option is a property of the custom chat and applies wherever it runs: for students in a shared chat and for the teacher in a logged-in chat.
- The image limit and the option can only be set while the feature toggle is `true`. If the toggle is later turned off, stored values stay but have no effect (AC-9).
- Students cannot use the teacher's attached images as reference images (AC-21).
- In custom chats and shared chats, the fullscreen view and the AI-label switch work as in normal chats, also for students (AC-22, AC-23). The choice is not stored, so a reload restores the label on every image.
- When the feature toggle is `true` and the option is off, the LLM is told that images cannot be created, so it can tell "not enabled" from "used up" (AC-19). This changes the system prompt of every custom chat in federal states with the toggle on.
- The image limit has no maximum. It is any whole number from 1 on (AC-4). The database doesn't enforce a range; the editor and the update schema validate it.
- Students learn about the remaining count only from the LLM's answer (AC-18). The UI doesn't show it (see scope).
- The prompt of the image stays visible in the AI activity of shared chats, as in normal chats (AC-24).
- The built-in help assistant has no editor, so its option stays off. Its prompt no longer claims that images are impossible in custom chats.

## Plan

Counting: each stored `generate_image` tool call in an assistant message of the session is one attempt (the tool runs once per answer). Count over the full stored messages, not the shortened history. Parallel requests of one session may exceed the limit by a few attempts; see the decision on atomic enforcement.

PR split: PR 1 = T0–T2 (editors, schema and migration; no runtime effect, the option is off by default), PR 2 = T4–T5, PR 3 = T6–T8, PR 4 = all new tests (T3 and the new tests of the other tasks). PR 2 and PR 3 need the migration of PR 1. The new tests are kept out of PR 1 to PR 3 so that those stay small; they still pass with the tests of PR 4.

- [x] T0 — Align this spec with the decisions (no stored counter, limit in shared chats only, AC references).
  - Depends on: None.
  - Touches: `specs/custom-chat-image-generation.md`.
  - Covers: AC-12 to AC-18, AC-26.
  - Verify: Read the spec; no reference to a missing AC.
- [x] T1 — Add the option and the image limit to assistants, characters and learning scenarios.
  - Depends on: None.
  - Touches: `packages/shared/src/db/schema.ts`, `packages/shared/migrations` (0117), `apps/chat-bot/e2e/utils/mock.ts`, service test literals in `packages/shared/src/{characters,learning-scenarios}`.
  - Covers: AC-5.
  - Verify: `pnpm db:check`, `pnpm check-types`, schema and journal tests in `packages/shared`.
- [ ] T2 — Show the option and the limit in the three editors.
  - Depends on: T1.
  - Touches: `apps/chat-bot/src/components/custom-chat/image-generation/`, the three editors and their `page.tsx`, `apps/chat-bot/messages/de.json`, `updateCharacter` in `packages/shared/src/characters/character-service.ts`.
  - Covers: AC-1 to AC-4.
  - Verify: Vitest for the editors and the update services; manual check with the toggle on and off, including an empty, a zero, a negative and a fractional limit (the last three are rejected).
- [ ] T3 — Test that duplicating and taking over from templates copies the option and the limit.
  - Depends on: T1.
  - Touches: `packages/shared/src/templates/template-service.test.ts`, `packages/shared/src/learning-scenarios/learning-scenario-admin-service.test.ts`.
  - Covers: AC-6.
  - Verify: `cd packages/shared && pnpm exec vitest run src/templates src/learning-scenarios src/characters src/assistants`.
- [x] T4 — Tool core and prompts: count attempts, restrict reference images, add the LLM information.
  - Depends on: T1.
  - Touches: `apps/chat-bot/src/app/api/chat/tools/generate-image-availability.ts` (new), `apps/chat-bot/src/app/api/chat/build-tools.ts`, `apps/chat-bot/src/app/api/utils/system-prompt.ts`, the four system prompt builders, the help assistant text in `apps/chat-bot/src/app/api/chat/system-prompt.ts`.
  - Covers: AC-12 to AC-19, AC-21 (reference rule), AC-30. The functions are not called by a chat service yet; T5 and T6 wire them, so the behavior is only observable after those tasks.
  - Verify: Vitest for `generate-image-availability`, `build-tools` and the system prompts.
- [x] T5 — Offer the tool in the chat of a logged-in teacher with a custom chat.
  - Depends on: T4.
  - Touches: `apps/chat-bot/src/app/api/chat/chat-service.ts` and its test.
  - Covers: AC-7 to AC-11, AC-15, AC-20, AC-28, AC-30.
  - Verify: `cd apps/chat-bot && pnpm exec vitest run src/app/api/chat`.
- [x] T6 — Shared chat backend: offer the tool, store images in the session, check reference images by session, bill reliably.
  - Depends on: T4.
  - Touches: `character-chat-service.ts`, `learning-scenario-chat-service.ts`, `shared-chat-conversation-service.ts`, `shared-chat-image-generation.ts` (new), `apps/chat-bot/src/app/api/chat/{build-tools,tools/generate-image-tool}.ts`, `apps/chat-bot/src/utils/images/{generated-image-service,image-generation-input-files}.ts`.
  - Covers: AC-7 to AC-13, AC-16, AC-17, AC-20, AC-21, AC-25 (storage side), AC-28 to AC-31. Display in the shared chat is T7.
  - Verify: Vitest for the services; a test that a file of another session is rejected; manual shared chat run with a limit of 1.
- [x] T7 — Shared chat display: session URLs, fullscreen view with the AI-label switch, translations, message actions and exports.
  - Depends on: T6.
  - Touches: `apps/chat-bot/src/utils/images/conversation-images.ts`, `components/chat/{messages,shared-header-bar}.tsx`, `components/shared-chat/generic-shared-chat.tsx`, `app/(unauth)/ua/download-shared-conversation-button.tsx`, `app/api/shared-chat/shared-chat-conversation-service.ts`, `apps/chat-bot/messages/{en,fr,it,ar,ru,uk}.json`.
  - Covers: AC-22 to AC-27.
  - Verify: Vitest for the components and utilities; manual shared chat check of copy, read aloud, conversation download and a generated document.
- [x] T8 — Update the documentation.
  - Depends on: T7.
  - Touches: `docs/concepts/chat-image-generation.md`, `docs/06-runtime-view.md`, `specs/image-fullscreen.md`, `specs/chat-image-generation.md`.
  - Covers: Documentation impact.
  - Verify: Read the changed documents against the code.

## Verification

- AC-5 — `pnpm db:check` → passed. Migration 0117 adds the option with `DEFAULT false NOT NULL`, so existing rows have the option off. It adds the limit of characters and learning scenarios as `NOT NULL`: the column gets the default 5 once, so existing rows get 5, and the default is dropped again, so the default of new rows comes from the code (`$defaultFn`) and changing it needs no migration.
- AC-1 to AC-4 (T2) — `cd apps/chat-bot && pnpm exec vitest run src/components/custom-chat` → the edit view tests cover: the option off hides the limit field, the assistant editor never shows it, the field shows the stored limit, also after the option is switched on again, the field is required, an emptied field can be typed, and leaving the field saves. `cd packages/shared && pnpm exec vitest run src/characters src/learning-scenarios` → the update accepts enabling together with a limit, keeps the limit when the option is switched off, stores a limit of 1, and rejects `0`, `-1` and `1.5`. A limit cannot be `null` any more because the column is `NOT NULL`, so there are no tests for a missing limit.
- AC-6 (T3) — `cd packages/shared && pnpm exec vitest run src/templates src/learning-scenarios src/characters src/assistants` → copying an assistant, a character, a learning scenario and an official template keeps the option and the limit.
- AC-12 to AC-19, AC-21 (T4) — `cd apps/chat-bot && pnpm exec vitest run src/app/api src/utils/images` → counting attempts per answer including failed calls and ignoring rejected repeated calls, the decision table of `resolveCustomChatImageGeneration`, the three prompt texts, the state in the prompts of assistant, character and learning scenario, the help assistant text, and the reference image filter in `buildTools`.
- AC-7 to AC-11, AC-15, AC-16 (T5) — `chat-service.test.ts`: the image model is offered only with toggle, option and image model; the limit applies to a character and a learning scenario in the own chat of the teacher, counts the stored image answers, withdraws the tool when used up, gives a regenerated answer a new attempt, and does not apply to an assistant; the help assistant never gets the tool.
- AC-7 to AC-13, AC-16, AC-17, AC-20, AC-21, AC-25, AC-28 to AC-31 (T6) — tests for the gate of the shared chat, the stored session image, the session scoped reference images (another session, material of a user and unknown IDs are rejected), attaching the image after the answer is saved, and billing when saving the answer fails.
- AC-22 to AC-27 (T7) — tests for the session URL of a generated image, fullscreen with the AI-label switch, the history marking generated images without exposing other metadata, the label provider of the shared chat and the shared download following the switch.
- Mutation check — the tests fail when I temporarily break the session check, the owner check with `null`, the user of the stored image, tying the image to the session, the billing order, the label provider, the hidden labels of the download, the scoped URL, the attempts source, the assistant exclusion or the limit in the own chat.
- Environment — `tsc --noEmit` in `packages/shared` and `apps/chat-bot` → no errors outside `packages/ai-core`; `eslint` and `prettier --check` on the touched files → no errors. Root `pnpm lint` and `pnpm check-types` fail on `ai-core` (missing `@anthropic-ai/sdk`, `@google/genai`, `@anthropic-ai/vertex-sdk`), the installed Node (26.14.0) is below the required 26.15.1, and one test file of `packages/shared` (`personal-context-generation-service.test.ts`) fails while importing `@ais-chat/ai-core` for the same reason. The tests of `apps/chat-bot` were run with a temporary vitest config outside the repository that replaces the missing packages; they were not run with the real packages.
- AC-1 to AC-4 (T2, manual part) — not run: toggle on and off in the three editors, the missing limit field in the assistant editor, switching the option on (the field gets 5), clearing the field and a zero, negative and fractional limit. Needs a running app with the feature toggle enabled for a federal state.
- AC-7 to AC-27 (T4 to T7, end to end) — not run: a shared chat and an own chat of a teacher in a browser with a limit of 1, including that a generated image can be loaded in its session and not in another one, copy, read aloud, conversation download and a generated document with the AI label on and off, in a non-German language.
- Translations (T7) — the wording of the translations in `en`, `fr`, `it`, `ar`, `ru` and `uk` was written by me and has not been reviewed by a native speaker.
- Documentation impact (T8) — read `docs/concepts/chat-image-generation.md`, `docs/06-runtime-view.md`, `specs/image-fullscreen.md` and `specs/chat-image-generation.md` against the code: the option and limit fields, `resolveCustomChatImageGeneration`, `countImageGenerationAttempts` (full stored messages, failed calls count), the reference image filter in `buildTools`, session files with `userId` `null` read through `verifySharedChatFileAccess`, and `cleanupExpiredSharedChatFiles`, which deletes every file mapped to an expired session, including generated images.
