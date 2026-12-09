# Image generation in the chat (TD-1711)

## Objective

Teachers can create images today only on the separate image generation page. They want to ask for an image in a normal chat and get it inside the answer, next to the text, without switching pages. They also want to change images they uploaded or generated earlier in the same chat.

An earlier attempt (`feat/TD-1711-chat-image-generation`) was not merged. It was unclear how it should work and too complex. This spec replaces it. Wherever a simple option and a flexible one both work, it picks the simple one.

## Scope

- In scope:
  - A tool for generating images in the **normal chat**.
  - Showing the generated image inside the answer.
  - Using earlier chat images as references.
  - Showing the step in AI activity.
  - Billing.
  - The AI marker.
  - The behavior of the four message action buttons (copy, download, regenerate, read aloud).
- Out of scope:
  - Assistant, character and learning-scenario chats, and shared chats.
  - Alt text written by the model.
  - Choosing a model, style or aspect ratio in the chat.
  - More than one image per answer.
  - Translations beyond `de.json`.
  - Changes to the existing image generation page.
  - A separate download button for the image.
  - Full-screen view.

## Acceptance criteria

### Availability

- AC-1: Given the federal state's `isImageGenerationEnabled` flag is `true` and an image model is available, the image generation tool is offered to the model in a normal chat (no assistant, character or learning scenario).
- AC-2: Given the flag is `false` or missing, the model is not offered the tool, and asking for an image produces no image.
- AC-3: In assistant, character and learning-scenario chats, the model is not offered the tool, even when the flag is `true`.
- AC-4: Given the flag is `true`, but the federal state has no image model, the model is not offered the tool. The chat works as before.

### Generation and display

- AC-5: Given the tool is available, a request such as "Erstelle ein Bild eines herbstlichen Waldes" creates one image with the federal state's default image model (static role `default-image`). If that model isn't available to the federal state, the first available image model is used, as on the image generation page.
- AC-6: The generated image appears in the answer at the position where the model refers to it by its file ID. All three layouts from the design are possible: image only, image then text, text then image.
- AC-7: If the answer text doesn't refer to the generated image, the image appears at the end of the answer.
- AC-8: While the image is being generated, the answer shows no "Bild generiert" text and no placeholder for the finished image. The image only appears once generation is complete.
- AC-9: After a page reload, the image appears at the same place in the answer.
- AC-10: Every generated image in the chat shows the AI marker, as on the image generation page.

### One image per answer

- AC-11: The model can call the image generation tool at most once per answer, whether the call succeeds or fails. Any further call in the same answer fails without creating or charging an image. The answer shows at most one generated image.
- AC-12: Once that one call has failed, the answer contains no image. The model tells the user that no image could be created. The user gets a new attempt by sending a new message or using **Regenerate**.

### Reference images

- AC-13: Given the chat contains uploaded or previously generated images, a request such as "Mach das Bild schwarz-weiß" or "Füge das angehängte Baumhaus hinzu" creates a new image based on the images the model selects by file ID.
- AC-14: Any image in the current chat can be used as a reference, up to 4 per generation. A call with more than 4 references, or with a file ID that is not an image of this chat, fails. No image is created and nothing is charged.
- AC-15: Given the default image model doesn't support input images, a call with references fails, and the model explains this to the user. A call without references still works.

### AI activity

- AC-16: AI activity shows a "Bild generieren" step with the prompt the model sent, below the title, while generating and after a reload.
- AC-17: A failed generation shows the step as failed. The model's answer briefly explains that no image could be created. The text written so far is kept.

### Costs

- AC-18: A successful generation is charged to the federal state's API key and counted in the user's budget, the same way as on the image generation page. It also shows up in the user's usage.
- AC-19: A failed generation, including a safety block, is not charged.
- AC-20: If the user's budget is used up before the request, the chat responds as it does today when the budget is used up.

### Message actions

- AC-21: **Copy** on an answer with an image copies text, formatting and the image as rich content where the browser supports it. The copied image has the AI marker baked in. Plain-text pasting gives the text without the image. For an image-only answer, rich pasting gives the image.
- AC-22: **Download** creates the Word file as before, with the generated image embedded at its position in the answer and the AI marker baked in.
- AC-23: **Regenerate** creates the answer again, as before. The new answer may contain a new image, and that image is charged again. The previous answer's image is no longer shown in the chat.
- AC-24: **Read aloud** reads the text as before and says "Generiertes Bild" where the image is. For an image-only answer, it reads only "Generiertes Bild".

## Requirements and impact

- **Non-functional requirements:**
  - Generated images have no model-written alt text. The chat image gets a fixed accessible label ("Generiertes Bild").
  - The AI marker is decorative and not announced on its own.
  - Image URLs are short-lived signed URLs or app routes that check ownership. Images are never public.
- **Data model:**
  - Generated images are stored like other chat files: in S3 and as a file record linked to the assistant message in the **App DB**.
  - Usage goes to the existing conversation usage table (App DB) and the existing image usage tracking table (**API DB**).
  - No new tables are expected. The plan confirms whether a column is needed.
  - Deleting the chat deletes its generated images, as with uploaded files.
  - Tool arguments and results are stored and must stay parseable (see `docs/concepts/ai-activity.md`).
- **Identifiers:**
  - The **file ID** is the only identifier for images: for references in the tool call, in the tool result, in the answer text, and when displaying or exporting.
  - No slot numbers, file names or extra reference IDs.
  - The model must know the file IDs of all images in the chat, both uploaded and generated.
- **Tool contract:**
  - Input: a prompt and optional reference file IDs (at most 4). No alt text.
  - Success result: the generated image's file ID.
  - Failure: the step is marked as failed, and the model gets a short reason it can explain to the user.
- **Interfaces and errors:**
  - Changes the chat answer, AI activity, and the copy, download and read-aloud output.
  - No public API changes.
  - Errors don't break the answer; they are covered in AC-11, AC-12, AC-14, AC-15, AC-17 and AC-19.
- **Access control:**
  - Who may use the tool is decided only by the feature flag and the chat type (AC-1 to AC-3). These are the same users who can use the image generation page, including students when student access is on.
  - Only images from the current chat can be references (AC-14). Users can never reference another user's file.
  - The gate is decided once, when the tool list is built. When the tool is not in the list, nothing else checks for it again.
- **Side effects:**
  - An external image generation call goes through the existing safety check.
  - Usage is billed and reported through the existing usage event, as on the image generation page.
- **Other criteria:**
  - There is no image model, style or aspect-ratio selection; the provider default size is used.
  - All new UI text goes into `de.json` only. Wording may be provisional; final translations follow.
- **Tests:**
  - Unit tests: tool gating by flag and chat type, including when no image model exists.
  - Unit tests: the one-call limit, both after a success and after a failure.
  - Unit tests: reference validation (count, foreign IDs, model without input-image support).
  - Unit tests: activity step building and parsing of stored results.
  - Unit tests: placing the image in the answer, including the fallback at the end.
  - Unit tests: the read-aloud and copy text.
  - Unit tests: embedding the image in the Word file.
  - Unit tests: billing on success and no billing on failure.
  - Manual or e2e check of the three design layouts and reload.
- **Documentation impact:**
  - Add `docs/concepts/chat-image-generation.md`, covering the flow, the file-ID rule and the one-image limit, and link it in `docs/concepts/README.md`.
  - No user guide changes are known.

## Decisions

- Only the normal chat gets the tool. Chat type and feature flag are checked once, when the tool list is built, so the check isn't repeated in several places.
- The tool is available to the same users as the image generation page (feature flag only), not only to teachers.
- The default image model is used. There is no model choice in the chat.
- The file ID is the single identifier for images everywhere. The earlier attempt's slot numbers and separate references are dropped. The plan reuses the existing `attachment://<fileId>` reference if it works for this purpose.
- The tool call has no alt text. The chat uses a fixed label ("Generiertes Bild") for accessibility and read-aloud.
- Any image in the chat can be used as a reference, with at most 4 per call (not just the last 4).
- If the model doesn't refer to the generated image in the text, the image is added at the end, so an image that was paid for is never lost.
- The answer shows no "Bild generiert" text before the image is finished.
- The AI marker works as on the image generation page, and that implementation is reused where possible.
- The model can call the tool once per answer, whether the call succeeds or fails. This is simpler than counting only successful calls, and it rules out repeated safety blocks or repeated charges. The cost is that a fixable error, such as a wrong reference, ends the attempt for that answer.
- Copy uses the existing rich-text copy, including the image, with the AI marker baked in, as for the Word download. Read aloud says "Generiertes Bild" at the image position. Download embeds the image in the Word file.
- Failures are explained by the model in the answer, not shown as a general chat error.

## Open questions

None.
