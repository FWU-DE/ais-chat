# Image generation in custom chats and shared chats

Follow-up to [Image generation in the chat (TD-1711)](chat-image-generation.md), which is shipped and covers the normal chat only.

## Objective

Teachers can allow image generation in an assistant, a character or a learning scenario and cap how many images a student may create in one session of a shared chat. Students in a shared chat and teachers using the custom chat can then create images in the conversation. The costs go to the teacher's budget.

## Terms

This spec uses the terms from the [glossary](../docs/09-glossary.md), the terms from the [TD-1711 spec](chat-image-generation.md#terms) (image generation tool, generated image, reference image, answer, message download, conversation download, generated document) and these:

- **Image generation option:** the setting of an assistant, character or learning scenario that allows image generation in it. The UI label is **Bildgenerierung**.
- **Image limit:** the optional maximum number of image generation attempts per session of a shared chat, set together with the option.
- **Session:** one student's conversation in a shared chat (identified by its `sharedSessionId`, kept in the student's browser).
- **Image generation attempt:** every call of the image generation tool in an answer of a session, whether it succeeds or fails.
- **Owner teacher:** the teacher who shared the shared chat, whose federal state and budget apply to it.
- **Normal chat** and **custom chat** as in the glossary and the TD-1711 spec: a normal chat has no assistant, character or learning scenario. A custom chat is a chat with one of them.

## Scope

- In scope:
  - The image generation option and the image limit in the editors of assistants, characters and learning scenarios.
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
  - An image limit in the chat of a logged-in teacher.
  - A **Message download** in shared chats. It doesn't exist there today.
  - Choosing a model or style, and more than one image generation per answer.
  - Changes to the budgets and to the token volume of shared chats.

## Acceptance criteria

### Setting in the editor

- AC-1: Given the feature toggle `isImageGenerationEnabled` is `true`, the editor of an assistant, a character and a learning scenario shows the option **Bildgenerierung**, switched off by default.
- AC-2: Given the feature toggle is `false` or missing, the editors of an assistant, a character and a learning scenario show neither the option nor the image limit.
- AC-3: Given the option is switched on, the editor shows the field for the image limit. The field is empty by default, which means no limit. The label states that the limit applies per student session in a shared chat.
- AC-4: Given the image limit is not empty, it must be a whole number of at least 0. Otherwise saving fails, the editor shows a validation message at the field, and nothing is saved. A limit of 0 means that no image can be generated in a shared chat (AC-13).
- AC-5: After the release, every existing assistant, character and learning scenario has the option switched off.
- AC-6: Duplicating an assistant, a character or a learning scenario, or taking one over from a school, community or official template, copies the option and the image limit.

### Availability

- AC-7: Given the feature toggle is `true`, the federal state has an image model, and the option is switched on, the image generation tool is offered to the LLM in the chat with that custom chat. This holds for a student in a shared chat and for a logged-in teacher. In a shared chat, the federal state is the one of the owner teacher.
- AC-8: Given the option is switched off, the image generation tool is not offered to the LLM. The chat works as before, and asking for an image creates no generated image.
- AC-9: Given the feature toggle is `false` or missing, the image generation tool is not offered to the LLM, even if the option is switched on. The chat works as before, and asking for an image creates no generated image.
- AC-10: Given the federal state has no image model, the image generation tool is not offered to the LLM, even if the option is switched on. The chat works as before, and asking for an image creates no generated image.
- AC-11: Changing the option, the image limit or the feature toggle applies from the next message on, including in sessions that are already running.

### Image limit

- AC-12: Given a shared chat, the image limit is `n` and the session has fewer than `n` image generation attempts, the image generation tool is offered to the LLM.
- AC-13: Given a shared chat, the image limit is `n` and the session has `n` image generation attempts, the image generation tool is not offered to the LLM. The LLM is told that the limit for this session is used up. Asking for an image creates no generated image.
- AC-14: Given the image limit is empty, the number of image generation attempts is not capped. Each answer still allows one generated image at most (TD-1711 AC-13).
- AC-15: Image generation attempts are counted per session of a shared chat. A new session starts with zero attempts, and sessions don't affect each other. In the chat of a logged-in teacher, the image limit has no effect and the number of attempts is not capped (as in AC-14).
- AC-16: Given an answer in a shared chat is regenerated, the attempts in the replaced answer no longer count, and the regenerated answer can use one attempt.
- AC-17: Given the teacher changes the image limit, the attempts already counted stay. A limit below the number of attempts means the image generation tool is not offered.
- AC-18: Given a shared chat, the image limit is `n` and the session has `k` attempts with `k` below `n`, the LLM is told that `n - k` image generations are left in this session.
- AC-19: Given the feature toggle is `true` and the option is switched off, the LLM is told that images cannot be created in this chat. This differs from AC-13, where the LLM is told that the limit is used up. Given the feature toggle is `false` or missing, the LLM gets no information about image generation.

### Generation and display

- AC-20: Where the image generation tool is offered, generating images, showing them in the answer, the aspect ratio, the one-generation-per-answer rule and failure handling behave as in TD-1711 AC-5 to AC-14.
- AC-21: In a shared chat, the reference images are the images of the student's session, up to 4 per call. Images attached by the teacher to the custom chat are not reference images. A call with a file ID from another session or from another source fails. Nothing is created and nothing is charged. In the chat of a logged-in teacher, the reference images are the images of the conversation (TD-1711 AC-16), and images attached to the custom chat are not reference images either.
- AC-22: In the chat of a logged-in teacher, a generated image has the fullscreen view with the AI-label switch, with the behavior of the [fullscreen spec](image-fullscreen.md) (AC-1, AC-5, AC-7, AC-8, AC-11 to AC-15).
- AC-23: In a shared chat, a generated image has no fullscreen button and doesn't open in fullscreen. Nobody can switch the AI marker off, so the image always has the marker.
- AC-24: In a chat where the image generation tool is offered, including a shared chat, the AI activity shows a "Bild generiert" step as in TD-1711 AC-18 and AC-19, also after a page reload.
- AC-25: A generated image of a shared chat can only be loaded in the session it was created in. Other sessions and the public get no access.

### Message actions and exports

- AC-26: For an answer with a generated image in these chats, **Copy**, **Message download**, **Regenerate** and **Read aloud** behave as in TD-1711 AC-23 to AC-26. In the chat of a logged-in teacher, they use the current AI-label choice of each image, as in the fullscreen spec (AC-14). In a shared chat, they always include the AI marker. There is no **Message download** in a shared chat.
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
  - **App DB.** Assistants, characters and learning scenarios store the option and the optional limit.
  - No new data stores the number of image generation attempts. It follows from the image generation tool calls stored with the answers of the session (AC-15, AC-16).
  - Generated images of shared chats are stored as session files and are not tied to a logged-in user.
  - Usage goes to the existing usage tables of the App DB and the existing image usage tracking table of the API DB. A migration is needed. Schema design is left to the plan.
- **Interfaces and errors:**
  - Changes the editors of assistants, characters and learning scenarios, the chat of a logged-in teacher with these custom chats, the shared chat and its AI activity.
  - No public API changes.
  - Validation errors in the editor: AC-4. Chat errors: as TD-1711 AC-13, AC-14, AC-17 and AC-19, shown by the LLM in the answer.
- **Access control:**
  - Only the owner of an assistant, character or learning scenario can change the option and the limit, as for the other settings.
  - Students can neither change the settings nor influence the limit. They only see images of their own session (AC-21, AC-25).
  - The gate is decided from the owner teacher's settings and federal state each time the tool list is built.
- **Side effects:**
  - An external call to the image provider.
  - Usage is billed and reported through the existing usage events. Shared chats report it as anonymous usage.
- **Other criteria:**
  - TD-1711 AC-3 (no tool in a custom chat) stays true for custom chats with the option switched off. AC-7 replaces it for custom chats with the option switched on.
  - Teachers using the custom chat in their own chat get the same behavior as students, except the image limit (AC-15) and the fullscreen view and AI-label switch (AC-22, AC-23).
- **Existing code to extend:** the image generation tool builder and its once-per-answer rule, the tool list built for chats, the chat services for assistants, characters and learning scenarios, the shared-chat file and conversation services, and the editors of these custom chats.
- **Tests:** availability for each combination of toggle, option and image model (AC-7 to AC-10); the limit with and without regeneration, counted from the full stored answers and not from the shortened history (AC-12 to AC-17); information passed to the LLM (AC-13, AC-18, AC-19); validation of the limit (AC-4); access to images from a foreign session and rejection of images attached to the custom chat (AC-21, AC-25); billing for success and failure, also when saving the answer fails (AC-28 to AC-30); unchanged behavior of the normal chat.
- **Documentation impact:** update [Chat image generation](../docs/concepts/chat-image-generation.md) (custom chats, shared chats, limit, session files) and the shared chat parts of the [runtime view](../docs/06-runtime-view.md). Mention in the TD-1711 spec or concept doc that custom chats are now covered by this spec. The scope of the [fullscreen spec](image-fullscreen.md) says generated images only appear in normal chats. Update it to include generated images in the chats of logged-in teachers with custom chats. Shared chats stay without the fullscreen view and the switch for generated images. No user guide changes.

## Decisions

- Each image generation attempt counts, successful or failed. The limit is technically enforced by not offering the tool once it is used up, not by a prompt instruction.
- The limit is optional. Without a limit, the shared chat's token volume and the teacher's budget cap the costs.
- The limit applies per session. A student who starts a new session (for example by clearing the browser storage or using another browser) starts with zero attempts. The token volume of the shared chat still caps the total costs.
- The image limit applies in shared chats only. Attempts are counted from the stored tool calls of the session, without a separate counter. Shared chats delete the replaced answer when regenerating, so a regenerated answer gets a new attempt, and students can get around the limit by regenerating. The token volume of the shared chat and the teacher's budget still cap the costs (AC-16).
- In the chat of a logged-in teacher, the option applies without a limit (AC-15).
- Assistants use the same option and limit setting as characters and learning scenarios. The costs go to the budget of the teacher who uses the assistant.
- Shared chats have no **Message download**, so AC-26 doesn't cover it there.
- Prompts and reference images get no additional safety check in shared chats, identical to the normal chat in TD-1711.
- The option is a property of the custom chat and applies wherever it runs: for students in a shared chat and for the teacher in a logged-in chat.
- The image limit and the option can only be set while the feature toggle is `true`. If the toggle is later turned off, stored values stay but have no effect (AC-9).
- Students cannot use the teacher's attached images as reference images (AC-21).
- In the chat of a logged-in teacher, the fullscreen view and the AI-label switch work as in normal chats (AC-22). In shared chats, generated images have neither, and the marker always stays (AC-23).
- When the feature toggle is `true` and the option is off, the LLM is told that images cannot be created, so it can tell "not enabled" from "used up" (AC-19). This changes the system prompt of every custom chat in federal states with the toggle on.
- The image limit has no maximum. It can be empty (no limit) or any whole number from 0 on (AC-4). The database doesn't enforce a range; the editor validates it.
- Students learn about the remaining count only from the LLM's answer (AC-18). The UI doesn't show it (see scope).
- The prompt of the image stays visible in the AI activity of shared chats, as in normal chats (AC-24).
- The built-in help assistant has no editor, so its option stays off. Its prompt no longer claims that images are impossible in custom chats.

## Plan

Counting: each stored `generate_image` tool call in an assistant message of the session is one attempt (the tool runs once per answer). Count over the full stored messages, not the shortened history. Two parallel requests of one session may exceed the limit by one attempt; the UI sends sequentially, so this is accepted.

PR split: PR 1 = T0–T3 (no runtime effect, the option is off by default), PR 2 = T4–T5, PR 3 = T6–T8. PR 2 and PR 3 need the migration of PR 1.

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
  - Verify: Vitest for the editors and the update services; manual check with the toggle on and off, including an empty, a zero and an invalid (negative or fractional) limit.
- [ ] T3 — Test that duplicating and taking over from templates copies the option and the limit.
  - Depends on: T1.
  - Touches: `packages/shared/src/templates/template-service.test.ts`, duplicate tests of the three services.
  - Covers: AC-6.
  - Verify: `cd packages/shared && pnpm exec vitest run src/templates`.
- [ ] T4 — Tool core and prompts: count attempts, restrict reference images, add the LLM information.
  - Depends on: T1.
  - Touches: `apps/chat-bot/src/app/api/chat/tools/generate-image-tool.ts`, `build-tools.ts`, `apps/chat-bot/src/app/api/utils/system-prompt.ts`, the four system prompt builders, the help assistant text in `apps/chat-bot/src/app/api/chat/system-prompt.ts`.
  - Covers: AC-12 to AC-19, AC-21 (reference rule), AC-30.
  - Verify: Vitest for the tool, `build-tools` and the system prompts.
- [ ] T5 — Offer the tool in the chat of a logged-in teacher with a custom chat.
  - Depends on: T4.
  - Touches: `apps/chat-bot/src/app/api/chat/chat-service.ts` and its test.
  - Covers: AC-7 to AC-11, AC-15, AC-20, AC-28, AC-30.
  - Verify: `cd apps/chat-bot && pnpm exec vitest run src/app/api/chat`.
- [ ] T6 — Shared chat backend: offer the tool, store images in the session, check reference images by session, bill reliably.
  - Depends on: T4.
  - Touches: `character-chat-service.ts`, `learning-scenario-chat-service.ts`, `shared-chat-conversation-service.ts`, `shared-chat-file-service.ts`, `apps/chat-bot/src/utils/images/{generated-image-service,image-generation-input-files}.ts`.
  - Covers: AC-7 to AC-13, AC-16, AC-17, AC-20, AC-21, AC-25, AC-28 to AC-31.
  - Verify: Vitest for the services; a test that a file of another session is rejected; manual shared chat run with a limit of 1.
- [ ] T7 — Shared chat display: session URLs, AI marker without fullscreen, translations, message actions and exports.
  - Depends on: T6.
  - Touches: `apps/chat-bot/src/utils/images/conversation-images.ts`, `components/chat/chat-image.tsx`, `components/shared-chat/generic-shared-chat.tsx`, `apps/chat-bot/messages/{en,fr,it,ar,ru,uk}.json`.
  - Covers: AC-22 to AC-27.
  - Verify: Vitest for the components and utilities; manual shared chat check of copy, read aloud, conversation download and a generated document.
- [ ] T8 — Update the documentation.
  - Depends on: T7.
  - Touches: `docs/concepts/chat-image-generation.md`, `docs/06-runtime-view.md`, `specs/image-fullscreen.md`, `specs/chat-image-generation.md`.
  - Covers: Documentation impact.
  - Verify: Read the changed documents against the code.

## Verification

- AC-5 — `pnpm db:check` → passed. `cd packages/shared && pnpm exec vitest run src/db/migration-snapshot.test.ts src/db/journal.test.ts` → passed. Migration 0117 adds both columns with `DEFAULT false NOT NULL` for the option and a nullable limit, so existing rows have the option off. `vitest run src/characters src/learning-scenarios src/assistants src/templates` in `packages/shared` → 325 tests passed.
- T1 type check — `tsc --noEmit` in `packages/shared` and `apps/chat-bot` reports errors only in `packages/ai-core` (missing modules `@anthropic-ai/sdk`, `@google/genai`, `@anthropic-ai/vertex-sdk`), none in changed files. Root `pnpm lint` and `pnpm check-types` fail on these `ai-core` errors; the installed Node (26.14.0) is below the required 26.15.1 and the install is out of sync. Not verified on a clean tree.
