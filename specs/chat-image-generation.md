# Image generation in the chat (TD-1711)

## Objective

Currently teachers can create images only on the separate image generation page. They want to generate an image in a normal chat and get it inside the answer. They also want to change images they uploaded or generated earlier in the same conversation.

## Terms

This spec uses the terms from the [glossary](../docs/09-glossary.md) and these:

- **Normal chat:** a conversation of type `chat` without a custom chat.
- **Image generation tool:** the new tool the LLM calls to create an image.
- **Generated image:** an image created by the image generation tool.
- **Reference image:** an uploaded or generated image of the same conversation that the image generation tool uses as input.
- **Answer:** the assistant message, including the generated image.
- **Message download:** the download button below an answer (Word file).
- **Conversation download:** the download of the whole conversation (Word file).
- **Generated document:** a file created by the existing document generation tool (DOCX, PDF, PPTX, HTML).

## Scope

- In scope:
  - The image generation tool in the normal chat.
  - Showing the generated image inside the answer.
  - Reference images.
  - Aspect ratio of the generated image.
  - The AI activity step.
  - Billing.
  - The AI marker.
  - The message actions below the answer (copy, message download, regenerate, read aloud).
  - Generated images in the conversation download and in generated documents.
- Out of scope:
  - Custom chats and shared chats.
  - A safety check of the image prompt or the reference images. The safety model is not called by the image generation tool.
  - Alt text as an input to the image generation tool (the LLM writes alt text in its answer, see Requirements).
  - Choosing a model or style in the chat.
  - More than one image generation per answer.
  - Translations beyond `de.json`.
  - Changes to the existing image generation page.
  - A separate download button for the generated image.
  - Full-screen view.

## Acceptance criteria

### Availability

- AC-1: Given the feature toggle `isImageGenerationEnabled` is `true` and the federal state has an image model, the image generation tool is offered to the LLM in a normal chat.
- AC-2: Given the feature toggle is `false` or missing, the image generation tool is not offered to the LLM. The chat works as before, and asking for an image creates no generated image.
- AC-3: Given the feature toggle is `true`, the image generation tool is still not offered to the LLM in a custom chat.
- AC-4: Given the feature toggle is `true`, but the federal state has no image model, the image generation tool is not offered to the LLM. The chat works as before, and asking for an image creates no generated image.

### Generation and display

- AC-5: Given the image generation tool is available, a request such as "Erstelle ein Bild eines herbstlichen Waldes" creates one generated image. It uses the same default image model that the image generation page preselects for the federal state.
- AC-6: The generated image appears in the answer at the position where the LLM refers to it by its file ID. The image can appear anywhere in the answer, before, between or after text parts.
- AC-7: The LLM is instructed to always show the generated image in the answer. If the answer doesn't refer to the generated image, the image isn't shown.
- AC-8: While the image is being generated, the answer shows no text and no placeholder for the generated image. The image only appears once generation is complete.
- AC-9: After a page reload, the generated image appears at the same position in the answer.
- AC-10: Every generated image in the conversation shows the AI marker, as on the image generation page.

### Aspect ratio

- AC-11: Given the user asks for a format (for example "im Querformat" or "Hochformat"), the generated image has the matching aspect ratio: square, landscape or portrait. These are the same aspect ratios as on the image generation page.
- AC-12: Given the user doesn't ask for a format, the generated image is square, the same default as on the image generation page.

### One image generation per answer

- AC-13: The LLM can call the image generation tool at most once per answer, whether the call succeeds or fails. Any further call in the same answer fails without creating or charging a generated image.
- AC-14: Once that one call has failed, the answer has no generated image. The LLM tells the user that no image could be created. The user gets a new attempt by sending a new message or using **Regenerate**.

### Reference images

- AC-15: Given the conversation contains uploaded or generated images, a request such as "Mach das Bild schwarz-weiß" or "Füge das angehängte Baumhaus hinzu" creates a generated image based on the reference images the LLM selects by file ID.
- AC-16: Any image of the current conversation can be a reference image, up to 4 per call. A call with more than 4 reference images, or with a file ID that is not an image of this conversation, fails. Nothing is created and nothing is charged.
- AC-17: Given the default image model doesn't support input images, a call with reference images fails, and the LLM explains this to the user. A call without reference images still works.

### AI activity

- AC-18: Once the image generation tool has finished, AI activity shows a "Bild generiert" step. The prompt the LLM sent is shown below the title. Like the other tools, the step isn't shown while the tool is running. It is still shown after a page reload.
- AC-19: When the call fails, the step is shown as failed.

### Costs

- AC-20: A successful image generation is charged to the federal state's API key and counted in the user's budget, the same way as on the image generation page. It also shows up in the user's usage.
- AC-21: When the image provider returns an error or times out, or the call fails validation (AC-13, AC-16, AC-17), nothing is charged.
- AC-22: The budget is checked only before and after the agent loop, as today. The image generation tool doesn't check the budget itself. A generated image may therefore take the user slightly over the budget. If the budget is already used up before the request, the normal chat responds as it does today.

### Message actions

- AC-23: **Copy** on an answer with a generated image copies text, formatting and the generated image as rich content where the browser supports it. The copied image has the AI marker baked in. Plain-text pasting gives only the text.
- AC-24: **Message download** creates the Word file as before. The generated image is embedded at its position in the answer, with the AI marker baked in.
- AC-25: **Regenerate** creates the answer again, as before. The new answer can contain a new generated image, and it is charged again. The previous answer's generated image is no longer shown in the conversation.
- AC-26: **Read aloud** reads the text as before and says "Generiertes Bild" where the generated image is.

### Conversation download and generated documents

- AC-27: **Conversation download** embeds each generated image at its position in its answer, with the AI marker baked in.
- AC-28: Given the conversation contains a generated image, the LLM can embed it in a generated document by its file ID, the same way as an uploaded image. The embedded image has the AI marker baked in.

## Requirements and impact

- **Non-functional requirements:**
  - The LLM writes a short alt text in the Markdown reference of a generated image. The chat uses it when it is non-empty (trimmed, at most 200 characters); otherwise the fixed label "Generiertes Bild" applies.
  - The AI marker is decorative and is not announced on its own.
  - Generated images are reachable only through short-lived signed URLs or app routes that check ownership. They are never public.
- **Data model:**
  - Generated images are stored like other conversation files: in S3, with a file record linked to the answer in the **App DB**.
  - The stored generated image has no AI marker, so it can be used as a reference image without copying the marker. The marker is added on display and baked in on export.
  - Usage goes to the existing conversation usage table (App DB) and the existing image usage tracking table (**API DB**).
  - No new tables are expected. The plan confirms whether a column is needed.
  - Deleting the conversation deletes its generated images, as with uploaded files.
  - Tool arguments and results are stored and must stay parseable (see `docs/concepts/ai-activity.md`).
- **Identifiers:**
  - The **file ID** is the only identifier for images. It is used for reference images in the tool call, in the tool result, in the answer, in generated documents, and when displaying or exporting.
  - The LLM must know the file IDs of all images in the conversation, both uploaded and generated.
- **Tool contract:**
  - Input: a prompt, an optional aspect ratio (square, landscape or portrait), and optional reference image file IDs (at most 4). No alt text.
  - Success result: the file ID of the generated image.
  - Failure: the step is shown as failed, and the LLM gets a short reason it can explain to the user.
- **Interfaces and errors:**
  - Changes the answer, AI activity, the message actions, the conversation download and generated documents.
  - No public API changes.
  - Errors don't break the answer: see AC-13, AC-14, AC-16, AC-17, AC-19 and AC-21.
- **Access control:**
  - Who may use the image generation tool is decided only by the feature toggle and the chat type (AC-1 to AC-3). These are the same users who can use the image generation page, including students when student access is on.
  - Only images of the current conversation can be reference images (AC-16). Users can never reference another user's file.
  - The gate is decided once, when the tool list is built. Nothing else checks it again.
- **Side effects:**
  - An external call to the image provider.
  - Usage is billed and reported through the existing usage event, as on the image generation page.
- **Other criteria:**
  - All new UI text goes into `de.json` only. Wording may be provisional; final translations follow.
- **Tests:**
  - Unit tests: gating by feature toggle and chat type, including a federal state without an image model.
  - Unit tests: the default image model matches the image generation page.
  - Unit tests: the aspect ratio requested by the LLM, and the default.
  - Unit tests: the one-call limit, after a success and after a failure.
  - Unit tests: reference image validation (count, foreign file IDs, a model without input-image support).
  - Unit tests: building the activity step only after the result, and parsing stored results.
  - Unit tests: placing the generated image in the answer.
  - Unit tests: read-aloud text and copied content.
  - Unit tests: embedding the generated image in the message download, the conversation download and generated documents.
  - Unit tests: billing on success, and no billing on an error, a timeout or a validation failure.
  - Manual or e2e check: an image with text before and after it, and a page reload.
- **Documentation impact:**
  - Add `docs/concepts/chat-image-generation.md`, covering the flow, the file-ID rule and the one-call limit, and link it in `docs/concepts/README.md`.
  - Update the [architecture docs](../docs/README.md) where the image generation tool changes entities, modules or core flows.
  - No user guide changes are known.

## Decisions

- Only the normal chat gets the image generation tool. Chat type and feature toggle are checked once, when the tool list is built.
- The image generation tool is available to the same users as the image generation page (feature toggle only), not only to teachers.
- The default image model is chosen with the same logic as on the image generation page. That logic is reused or made reusable, not duplicated. There is no model choice in the chat.
- The LLM picks the aspect ratio from the user's request: square, landscape or portrait, as on the image generation page. The default is square.
- The file ID is the single identifier for images everywhere. The plan reuses the existing `attachment://<fileId>` reference if it works for this purpose.
- The tool call has no alt text. The LLM writes the alt text in the Markdown reference of the answer, based on the prompt, without inventing details. The fixed label "Generiertes Bild" is the fallback and is used for read-aloud.
- Any image of the conversation can be a reference image, with at most 4 per call (not just the last 4).
- The LLM is instructed to always show the generated image. There is no fallback if it doesn't.
- The AI activity step appears only once the tool has finished, like all other tools. The answer shows no text or placeholder while the image is being generated.
- The AI marker works as on the image generation page, and that implementation is reused where possible. It is baked into the image on display too, so the copied image matches what is shown.
- The stored generated image has no AI marker. This keeps the marker from being copied into new images that use it as a reference image. It also leaves room to make the marker optional later.
- The LLM can call the image generation tool once per answer, whether the call succeeds or fails. This is simpler than counting only successful calls, and rules out repeated charges. The cost is that a fixable error, such as a wrong file ID, ends the attempt for that answer.
- The safety model is out of scope. The image generation tool doesn't run a safety check.
- The budget is checked only before and after the agent loop, as today. A slight overdraft from one generated image is accepted.
- Copy uses the existing rich-text copy, including the generated image with the AI marker baked in. Read aloud says "Generiertes Bild" at the image position.
- The message download, the conversation download and generated documents embed the generated image with the AI marker baked in.
- Failures are explained by the LLM in the answer, not shown as a general chat error.
- Generated images are marked with a flag in their file metadata; the flag decides the AI marker in exports (replaces the message-text rule).

## Plan

Four PRs as a stack, merged in order. Each one works on its own behind the feature toggle, and each brings the e2e tests for its own behavior:

- **PR 0 — TD-1832, Gemeinsamer Bildgenerierungsservice (T1):** refactor only. The shared image generation steps move into a service that the image generation page and the chat both use. No behavior change.
- **PR 1 — TD-1833, Bildgenerierungstool im Chat (T2–T5, T10):** the tool, display in the answer, AI activity, Regenerate, and the e2e tests for generation. After this PR, images can be generated and shown, but copy, read aloud and downloads still treat them like before.
- **PR 2 — TD-1834, Bilder kopieren, vorlesen und herunterladen (T6, T7, T11):** copy, read aloud, message download and conversation download, with their e2e tests. Copy stays separate from TD-1811, which covers general rich text.
- **PR 3 — TD-1835, Bilder in generierten Dokumenten (T8, T9, T12):** generated documents and documentation, with the e2e test for generated documents.

PR 0 is split out so PR 1 stays under the 1,000-line limit. PR 1 can't be split further, because without display (T4) a generated image would be charged but never visible.

- [x] T1 — Make the image generation building blocks reusable (PR 0, TD-1832).
  - Depends on: None.
  - Touches:
    - `packages/shared/src/image-generation/image-generation-service.ts`: one function that returns the federal state's default image model, or `undefined`, reusing `getAvailableImageModelsForFederalState` and `getDefaultImageModel`. The image generation page calls it too.
    - `apps/chat-bot/src/app/(authed)/(chat-bot)/image-generation/image-generation-service.ts` and `image-generation-input-files.ts`: move the steps "generate with billing, store in S3 and the file table, record usage" and "load and check input images" into a service both callers share. The image generation page keeps its behavior. The safety model is passed in only by the image generation page.
    - `ImageAspectRatioPreset` and `model.imageGenerationConfig.aspectRatio` are reused for the size.
  - Covers: AC-5, AC-11, AC-12, AC-16, AC-17, AC-20 (shared logic only).
  - Verify:
    - `pnpm --filter @ais-chat/shared test` and `pnpm --filter ais-chat-app test`. The existing image generation service tests pass unchanged.
    - Manually generate and edit an image on the image generation page.

- [x] T2 — Add the image generation tool, its gate and its AI activity step (PR 1, TD-1833).
  - Depends on: T1.
  - Touches:
    - `apps/chat-bot/src/types/tool-names.ts`, `apps/chat-bot/src/types/ai-activity.ts`
    - new `apps/chat-bot/src/app/api/chat/tools/generate-image-tool.ts` (tool and `generateImageActivity`)
    - `apps/chat-bot/src/app/api/chat/build-tools.ts`, `apps/chat-bot/src/app/api/chat/chat-service.ts`
    - `apps/chat-bot/messages/de.json` (`ai-activity` label "Bild generiert")
  - Details:
    - Arguments: `prompt`, optional `aspectRatio` (`quadratic`, `landscape`, `portrait`), optional `referenceFileIds` (at most 4).
    - Success result: `{ fileId }`.
    - The handler checks each reference file ID against the image files of this conversation from `relatedFileEntities`. If the default image model has no `supportedImageFormats`, a call with references fails.
    - The handler keeps a "called" flag per agent loop, so a second call fails without generating (AC-13).
    - The tool calls `generateImageWithBilling` from `@ais-chat/ai-core` directly, not the shared helper, because the helper writes the usage row itself and the chat would then charge twice. It reports the cost through `reportUsage` with zero tokens, as the jsxgraph tool does. `billImageGenerationUsageToApiKey` writes the API DB record. Failures return a `ToolErrorResult` and are not charged.
    - Activity: `generateImageActivity` builds the step with the prompt as detail below the title and the label "Bild generiert". It follows `list-models-tool.ts` and is registered in `toolActivityRegistry`, because `AI_ACTIVITY_TOOL_NAMES` requires it.
    - The generated file is linked to the answer in `persistAssistantMessage`, using the existing `assistantMessageId`.
    - Gate: `buildTools` receives the default image model only for a normal chat (no `characterId`, `learningScenarioId` or `assistantId`) with `isImageGenerationEnabled`. It builds the tool only when that model exists. The chat service resolves the model once.
  - Covers: AC-1 to AC-5, AC-11 to AC-22.
  - Verify: unit tests for
    - `build-tools.test.ts`: flag, chat type, no image model.
    - The tool: one-call limit after a success and after a failure; more than 4 references, a foreign file ID, a model without input images; no billing on a provider error or timeout; aspect ratio mapping and the square default.
    - The activity step: `createStep` with the prompt, `applyResult` on success, and a failed call.

- [x] T3 — Check the AI activity step behavior.
  - Depends on: T2.
  - Touches: `apps/chat-bot/src/app/api/chat/ai-activity-stream.ts` tests only, if needed. The step itself is part of T2.
  - Details: the step is shown only once the result is known, as for the other tools, and it survives a reload through `parsePersistedResult`.
  - Covers: AC-18, AC-19.
  - Verify:
    - `parsePersistedResult` tolerates unknown shapes and stored failures.
    - `ai-activity-stream.test.ts`: no publish before the result.

- [x] T4 — Show the generated image in the answer.
  - Depends on: T2.
  - Touches:
    - `apps/chat-bot/src/app/api/utils/system-prompt.ts`: tool guidelines that tell the LLM to always show the generated image once, using `![](attachment://<fileId>)` at the intended position.
    - `annotateMessageAttachmentNames` in `apps/chat-bot/src/app/api/chat/utils.ts`: also list images linked to assistant messages, so the LLM knows the file IDs of generated images (AC-15).
    - `apps/chat-bot/src/components/chat/markdown-display.tsx`: an `img` renderer that resolves `attachment://<fileId>` to `/api/files/<fileId>/scaled-image`. It uses the fixed label "Generiertes Bild" and the AI marker overlay from the image generation page (`@/assets/ai-badge.png`). Other image targets are not rendered, so the LLM can't load external images.
    - `chat-box.tsx`: generated images linked to the answer are not shown again as attachments.
    - `apps/chat-bot/messages/de.json`: the "Generiertes Bild" label.
  - Details: the image appears only once the final text has streamed in, because the reference is in the text. Nothing is shown while generating (AC-8). After a reload, the same Markdown renders the same position (AC-9). The ownership check of the scaled-image route already covers access.
  - Covers: AC-6 to AC-10, AC-15.
  - Verify:
    - Unit tests for the `img` renderer (resolved, foreign or unknown target, label) and for the attachment annotation of assistant messages.
    - Manually, in the Sandbox: an image with text before and after it, a page reload, a reference to an uploaded image and to a generated image.

- [ ] T5 — Regenerate.
  - Depends on: T4.
  - Touches: nothing new is expected. Regeneration soft-deletes the old answer, so its image is no longer shown.
  - Details: it's checked that the old answer's file link doesn't make the old image a reference image. If it does, detach the files of the deleted answer the way the image generation page does with `dbDetachFilesFromConversationMessages`.
  - Covers: AC-25.
  - Verify: manually regenerate an answer with an image and confirm the new image is charged again and the old one disappears. Add a unit test only if a code change is needed.

- [x] T6 — Copy and read aloud.
  - Depends on: T4.
  - Touches:
    - `apps/chat-bot/src/utils/files/chat-clipboard.ts`: keep generated images in the copied HTML (today all `img` are removed). Embed them as data URLs with the marker baked in by `bakeAiBadge`, so the paste target doesn't need a session.
    - `chat-box.tsx` and `clipboard-button.tsx`: `getHtml` may become async for this.
    - Plain text for copy and read aloud: like `replacePlotBlocks`, replace generated image references with "Generiertes Bild" for read aloud. For the plain-text part of the copy, leave them out.
  - Covers: AC-23, AC-26.
  - Verify:
    - Unit tests for the HTML (image kept, marker baked in) and for the plain text of both cases.
    - Manually paste into Word and into a plain-text editor, in Chrome and Firefox.

- [x] T7 — Message download and conversation download.
  - Depends on: T4.
  - Touches:
    - `apps/chat-bot/src/utils/files/conversation-export.ts`: images linked to assistant messages are not added again at the end of the answer. They are already in the content.
    - `apps/chat-bot/src/utils/files/markdown-docx.ts` and `document-images.ts`: resolve `attachment://<fileId>` of generated images and bake in the marker before embedding.
    - `download-conversation-message-button.tsx`, `download-conversation-button.tsx`: pass the image references.
  - Covers: AC-24, AC-27.
  - Verify:
    - Unit tests for the export Markdown (image at its position, not duplicated) and for the reference resolution with the marker.
    - Manually open both Word files.

- [x] T8 — Generated documents.
  - Depends on: T7.
  - Touches:
    - `apps/chat-bot/src/app/api/chat/tools/generate-document-description.ts`: the image hint names generated images too.
    - `generated-document-attachment.tsx`: `createImageReferences` already includes all conversation images. It's checked that generated images get the marker baked in for DOCX, PDF, PPTX and HTML.
    - The PDF route receives the images from the client, so baking in the client covers it.
  - Covers: AC-28.
  - Verify:
    - Unit tests for the reference map with the marker.
    - Manually create a DOCX, PDF, PPTX and HTML document with a generated image.

- [x] T9 — Documentation.
  - Depends on: T2–T8.
  - Touches:
    - new `docs/concepts/chat-image-generation.md` (flow, file-ID rule, one-call limit, marker only on display and export), linked in `docs/concepts/README.md`
    - `docs/06-runtime-view.md` (chat message tools)
    - `docs/concepts/file-generation.md` (generated images in documents)
    - `docs/09-glossary.md`, if the team wants the new terms there
  - Covers: documentation impact.
  - Verify: `pnpm format`. Review the docs against the code.

- [ ] T10 — E2E tests for generation, display and AI activity (PR 1, TD-1833).
  - Depends on: T5.
  - Touches:
    - `services/mock-llm/server.mjs`: after a `generate_image` tool output with a `fileId`, the mock LLM answers with `![](attachment://<fileId>)`. Today it repeats the raw tool output as text. The mock image model (`mock-image`) is already seeded as the `default-image` model and returns a solid-color PNG.
    - new `apps/chat-bot/e2e/tests/generic-chat/generate-image.test.ts`, using `MOCK_LLM_COMMANDS.CALL_TOOL('generate_image', …)` and the teacher login.
  - Details, one test per case:
    - Generation in a normal chat: the image appears in the answer with the AI marker and the label "Generiertes Bild", and the "Bild generiert" step is in AI activity. After a page reload, both are still there.
    - Reference image: a second message refers to the file ID of the first generated image. A new image appears.
    - Failure: a call with a foreign file ID shows the step as failed and no image.
    - Gate: the tool is not offered in an assistant chat. The system prompt, read with `RETURN_SYSTEM_PROMPT`, doesn't mention `generate_image`.
  - Covers: AC-1, AC-3, AC-5, AC-6, AC-9, AC-10, AC-14, AC-15, AC-16, AC-18, AC-19 (one case each, not every combination).
  - Verify: `cd apps/chat-bot && pnpm e2e generic-chat/generate-image.test.ts` against the Sandbox stack with the mock LLM.

- [x] T11 — E2E tests for the message actions (PR 2, TD-1834). Written with T10 in `generate-image.test.ts` on this branch, because the mock change and both test sets share one file. Check T10 in PR 1 and this together in GitHub CI.
  - Depends on: T7, T10.
  - Touches: `apps/chat-bot/e2e/tests/generic-chat/generate-image.test.ts`.
  - Details:
    - Message download and conversation download: the Word file is a valid DOCX (`PK` signature) and contains an embedded image (`word/media/` entry).
    - Copy: the clipboard HTML contains an `img` with a `data:` URL. Clipboard access is granted in the test context.
    - Read aloud is not tested end to end. The text sent to speech is covered by the T6 unit tests.
  - Covers: AC-23, AC-24, AC-27.
  - Verify: as in T10.

- [x] T12 — E2E test for generated documents (PR 3, TD-1835). Written in `generate-image.test.ts`; run in GitHub CI.
  - Depends on: T8, T10.
  - Touches: `apps/chat-bot/e2e/tests/generic-chat/generate-image.test.ts`.
  - Details: after a generated image, `generate_document` is called with `![](attachment://<fileId>)` in the content. The downloaded DOCX contains an embedded image. One format is enough, because all formats share the same image references.
  - Covers: AC-28.
  - Verify: as in T10.

### Risks

- **Request duration:** image generation can take a minute or more, and it runs inside the chat stream. Check whether the chat route or a proxy times out first. If it does, the call fails and is not charged (AC-21), but the user gets no image.
- **Speed of the rich copy:** baking the marker into the copied image takes time. Some browsers drop the clipboard permission if the write happens too late after the click. This can be avoided by passing a promise to `ClipboardItem`.
- **Older conversations:** stored tool calls and results stay parseable (see `docs/concepts/ai-activity.md`). The new tool only adds shapes, so nothing needs migrating.
- **Data model:** no new tables or columns are expected. Files of the answer use `conversation_message_file_mapping` like uploaded files, and conversation deletion and cleanup already handle them. If T5 shows that a column is needed, the plan is updated and `db-migration` is used.

### Decisions

- **Images in the answer's attachment list:** T4 hides generated images from the attachment list, because they're already shown in the text. The LLM is only told to show the generated image; nothing enforces it. As AC-7 says, an image the LLM doesn't refer to then isn't visible anywhere. Agreed.
- **E2E tests:** simple, broad coverage with the mock LLM and the mock image model, one case per behavior. Each PR adds the tests for its own behavior (T10–T12) instead of a separate test PR. E2E tests run only in GitHub CI; the Verification sections record them as "Not run locally; GitHub CI".

## Verification

### T1 (TD-1832)

- `pnpm --filter @ais-chat/shared test`: Passed (exit 0)
- `pnpm --filter @ais-chat/shared check-types`: Passed (exit 0)
- `pnpm --filter @ais-chat/shared lint`: Passed (exit 0)
- `apps/chat-bot`: `pnpm test`: Passed (exit 0)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0)
- Prettier check on changed files: Passed (exit 0)
- Manual check (generate and edit an image on the image generation page): Not run; no running stack was started for this subagent task.
- E2E: Not run locally; GitHub CI.

### T2 (TD-1833)

- `apps/chat-bot`: `npx vitest run` (full unit suite): Passed (exit 0; 77 files, 745 tests, 1 skipped)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0)
- Prettier on all changed and new files in `apps/chat-bot`: Passed (exit 0)
- New unit tests `generate-image-tool.test.ts` (10 tests) cover one call per answer, a failed call counting as the one call, no charge on provider failure, usage only after storing, aspect ratio and square default, the reference limit, foreign and non-image references, models without input images, and the activity step. A mutation that reported usage before the upload failed the order test, and the restored file passes.
- Manual check (generate an image in a normal chat): Not run locally.
- E2E: Not run locally; GitHub CI.

### T3 and T4 (TD-1833)

- `apps/chat-bot`: `npx vitest run` on `generated-image.test.tsx`, `utils.test.ts`, `system-prompt.test.ts`, `ai-activity-stream.test.ts`, `generate-image-tool.test.ts`: Passed (exit 0; 5 files, 59 tests)
- `apps/chat-bot`: `npx vitest run` (full unit suite): Passed (exit 0; 78 files, 765 tests, 1 skipped)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0)
- Prettier `--list-different` on all changed and new files in `apps/chat-bot`: Passed (exit 0)
- Manual check (image with text before and after, reload, uploaded and generated reference): Not run locally
- E2E: Not run locally; GitHub CI

### T6 (TD-1834)

- `apps/chat-bot`: `npx vitest run` on `generated-image-text.test.ts`, `chat-clipboard.test.ts`, `clipboard-button.test.tsx`, `generated-image.test.tsx`: Passed (exit 0; 4 files, 31 tests)
- `apps/chat-bot`: `npx vitest run` (full unit suite): Passed (exit 0; 80 files, 776 tests, 1 skipped)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0; one import-order fix in `chat-box.tsx` by `eslint --fix`)
- Prettier `--list-different` on all changed and new files in `apps/chat-bot`: Passed (exit 0)
- Manual paste into Word and a plain-text editor, Chrome and Firefox: Not run locally
- E2E: Not run locally; GitHub CI

### T7 (TD-1834)

- `apps/chat-bot`: `npx vitest run` on `conversation-export.test.ts`, `generated-image-references.test.ts`, `markdown-docx.test.ts`, `document-images.test.ts`: Passed (exit 0; 4 files, 29 tests)
- `apps/chat-bot`: `npx vitest run` (full unit suite): Passed (exit 0; 82 files, 782 tests, 1 skipped)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0; Prettier issues fixed with `prettier --write`, no import-order fixes)
- Prettier `--list-different` on all changed and new files: Passed (exit 0)
- Manually open both Word files: Not run locally
- E2E: Not run locally; GitHub CI

### T10 and T11 (e2e, written on TD-1834)

- `apps/chat-bot`: `playwright test ... --list`: Passed (exit 0; 3 tests listed in `generic-chat/generate-image.test.ts`)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0)
- `services/mock-llm/server.mjs`: `node --check`: Passed; the image answer helper was checked against success, error and plain-text outputs.
- E2E run of the three tests: Not run locally; GitHub CI only.

### T8 (TD-1835)

- `apps/chat-bot`: `npx vitest run` (full unit suite): Passed (exit 0)
- `apps/chat-bot`: `npx vitest run` on `generated-document-attachment.test.ts`, `generated-image-references.test.ts`, `system-prompt.test.ts`: Passed (exit 0; 3 files, 22 tests)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0)
- Prettier `--list-different` on all changed and new files: Passed (exit 0)
- Manual check (DOCX, PDF, PPTX, HTML with a generated image): Not run locally
- E2E: Not run locally; GitHub CI

### Generated flag (TD-1834)

- `apps/chat-bot`: `npx vitest run` (full unit suite): Passed (exit 0)
- `apps/chat-bot`: `npx vitest run` on `generated-image-references.test.ts`, `generated-image-service.test.ts`, `generate-image-tool.test.ts`: Passed (exit 0; 3 files, 15 tests)
- `apps/chat-bot`: `pnpm check-types`: Passed (exit 0)
- `apps/chat-bot`: `pnpm lint`: Passed (exit 0; one import-order fix in `generated-image-service.ts` by `eslint --fix`)
- Prettier `--list-different` on all changed and new files: Passed (exit 0)
- Manual check (open a DOCX with a generated image): Not run locally
- E2E: Not run locally; GitHub CI

### T9 and T12 (TD-1835)

- T9 docs: `docs/concepts/chat-image-generation.md` added and linked from `docs/concepts/README.md`; `docs/concepts/file-generation.md` and `docs/06-runtime-view.md` updated; the existing ADR link in both concept files fixed to `adr-011-file-generation.md`. Glossary left unchanged (optional in the plan). Prettier `--check` on the four docs: Passed (exit 0). Internal links checked by script: resolve.
- T12 e2e: `apps/chat-bot`: `pnpm check-types`: Passed (exit 0); `pnpm lint`: Passed (exit 0); `playwright test ... --list`: Passed (exit 0; 4 tests in `generic-chat/generate-image.test.ts`).
- E2E run of the document test: Not run locally; GitHub CI only.
