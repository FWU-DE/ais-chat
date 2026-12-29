# Image generation in the chat (TD-1711)

## Objective

Teachers can generate images directly in a normal chat, see them in the answer, and ask the chat to edit images they uploaded or generated earlier in the same conversation.

## Terms

This spec uses the terms from the [glossary](../docs/09-glossary.md) and these:

- **Normal chat:** a conversation of type `chat` without a custom chat.
- **Image generation tool:** the tool the LLM calls to create an image.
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
  - Custom chats and shared chats. These are covered by [Image generation in custom chats and shared chats](custom-chat-image-generation.md).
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
- AC-3: Given the feature toggle is `true`, the image generation tool is still not offered to the LLM in a custom chat. This holds for custom chats whose teacher did not enable image generation; [the follow-up spec](custom-chat-image-generation.md) offers the tool when the teacher does.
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

- AC-23: **Copy** on an answer with a generated image copies text, formatting and the marked image where the browser supports rich content. Plain-text pasting gives only the surrounding text. If rich copy is unavailable and the answer has no text to copy, the clipboard stays unchanged and no success message appears.
- AC-24: **Message download** creates the Word file as before. The generated image is embedded at its position in the answer, with the AI marker baked in.
- AC-25: **Regenerate** creates the answer again, as before. The new answer can contain a new generated image, and it is charged again. The previous answer's generated image is no longer shown in the conversation.
- AC-26: **Read aloud** speaks the generated image's alt text at its position in the answer. If the description is missing or blank, it says "Generiertes Bild".

### Conversation download and generated documents

- AC-27: **Conversation download** embeds each generated image at its position in its answer, with the AI marker baked in.
- AC-28: Given the conversation contains a generated image, the LLM can embed it in a generated DOCX, PDF, PPTX or HTML document by its file ID, the same way as an uploaded image. The embedded image has the AI marker baked in.

## Requirements and impact

- **Non-functional requirements:**
  - The LLM writes a short description when it inserts the image into the Markdown answer. The image and read-aloud use the same trimmed description of up to 200 characters, with "Generiertes Bild" as the fallback.
  - The AI marker is decorative and is not announced on its own.
  - Generated images are reachable only through short-lived signed URLs or app routes that check ownership. They are never public.
- **Data model:**
  - Generated images are stored like other conversation files: in S3, with a file record linked to the answer in the **App DB**.
  - The stored generated image has no AI marker, so it can be used as a reference image without copying the marker. The marker is added on display and baked in on export.
  - Usage goes to the existing conversation usage table (App DB) and the existing image usage tracking table (**API DB**).
  - The existing file metadata and conversation file mappings hold the provenance and message association.
  - Deleting the conversation deletes its generated images, as with uploaded files.
  - Tool arguments and results are stored and must stay parseable (see `docs/concepts/ai-activity.md`).
- **Identifiers:**
  - The **file ID** is the only identifier for images. It is used for reference images in the tool call, in the tool result, in the answer, in generated documents, and when displaying or exporting. Answers and generated documents refer to images as `attachment://<fileId>`.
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
  - Chat type, the feature toggle and an available image model determine whether the tool is offered (AC-1 to AC-4). These are the same users who can use the image generation page, including students when student access is on.
  - Only images of the current conversation can be reference images (AC-16). Users can never reference another user's file.
  - The gate is decided once, when the tool list is built. Nothing else checks it again.
- **Side effects:**
  - An external call to the image provider.
  - Usage is billed and reported through the existing usage event, as on the image generation page.
- **Other criteria:**
  - UI text for this feature is provided in German only (`de.json`).
- **Documentation impact:**
  - The flow, file-ID rule and one-call limit are covered in [Chat image generation](../docs/concepts/chat-image-generation.md). See [Document generation](../docs/concepts/document-generation.md) and the [runtime view](../docs/06-runtime-view.md) for the export and runtime flows.
  - No user guide changes.

## Decisions

- The LLM writes the alt text in the Markdown answer based on the prompt, without inventing details. It also chooses the aspect ratio from the user's request (AC-11 and AC-12).
- The displayed image includes the baked-in marker so it matches rich copy. The source remains unmarked so edits do not inherit the marker.
- The one-call limit prevents repeated charges. A fixable validation error, such as a wrong file ID, still uses the attempt for that answer (AC-13 and AC-14).
- Failures are explained by the LLM in the answer, not shown as a general chat error.
- Chat-generated files carry `metadata.generatedImage: true` from creation. Downloads use that flag to distinguish generated images from uploads.
