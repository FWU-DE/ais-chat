# Chat image generation

Teachers and students with product access can request an image in a normal chat when the state
enables image generation and has an image model. Chat uses the same default model as the image tab.
The normal chat input checks still apply. The tool skips the image tab's additional safety check
on the generated prompt and reference images, as specified in the [scope](../../specs/chat-image-generation.md#scope).

## Custom chats

Teachers can enable image generation on an assistant, character or learning scenario by setting a
positive limit. Each conversation starts with its own allowance. The model sees how many images
remain or whether generation is disabled or exhausted. Only conversations with images left get the tool.

The tool reserves one slot atomically before calling the provider. A failed call releases the slot.
A billed image counts even if storage fails or the user later regenerates the reply.

In an invite chat, starting a new conversation resets the allowance. Reloading or regenerating a
reply keeps the counter. The sharing teacher pays through the existing shared chat budget.
Each turn uses the current settings of the character or learning scenario, even when a different
teacher created the material.
Files belong to the anonymous conversation. The tool links the file before streaming the result so
the preview works immediately. Saving the assistant reply adds the message link for history and edits.
Regenerating a reply removes that link immediately. The regular cleanup job deletes unlinked
files from the database and storage once the files are at least a day old.

## From tool call to answer

1. The model gets one attempt per reply and can select up to four images from this conversation by file ID.
2. Both entry points call `generateAndStoreImage`. After the API key is charged, the service reports the
   cost before saving the file. The image tab records it immediately. Chat records the agent loop's
   usage even if saving the reply or linking the file fails.
3. The tool returns `{ fileId }`. Chat links that file to the assistant message and shows the tool result
   in AI activity. The model places the image using `![description](attachment://<fileId>)`.
   If the follow-up is empty or interrupted, chat appends the image to the streamed and saved
   reply unless the model already included it.
4. A reply can show several uploads and generated images from the conversation, even without a new
   tool call. Chat resolves only image IDs linked to current messages, including live tool results.
   Generated images show an AI marker by default. Uploads and stored originals stay unmarked.

## AI marker

The fullscreen switch controls every occurrence of the same file in the open conversation.
Chat keeps the file IDs with a hidden marker in memory until the page reloads. Copying or
downloading the image, copying a reply and downloading a reply or the conversation as Word
all use the current choice for each image.

## Copy and read-aloud

Rich copy includes each displayed image, even in speech-only mode. Plain text keeps the surrounding
text. Read-aloud speaks each description in order. Missing descriptions default to “Generiertes Bild”
for generated images and the filename for uploads.

## Word downloads

Message and conversation downloads embed the same images in the same order as the answer.
A comparison can show an earlier image alongside an edit. Using an image as input alone does
not add it to the answer.

## Generated documents

The document tool can reference images from the whole conversation. DOCX, PDF, PPTX and HTML
renderers load only referenced images and always bake the AI marker into generated images before
resizing, even when the user has hidden it in the conversation.
See [Document generation](document-generation.md).
