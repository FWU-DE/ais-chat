# Chat image generation

Teachers and students with product access can request an image in a normal chat when the state
enables image generation and has an image model. Chat uses the same default model as the image tab.
The normal chat input checks still apply. The tool skips the image tab's additional safety check
on the generated prompt and reference images, as specified in the [scope](../../specs/chat-image-generation.md#scope).

Custom chats and shared chats are covered by the [follow-up spec](../../specs/custom-chat-image-generation.md),
see [Custom chats and shared chats](#custom-chats-and-shared-chats).

## From tool call to answer

1. The model gets one attempt per reply and can select up to four images from this conversation by file ID.
2. Both entry points call `generateAndStoreImage`. After the API key is charged, the service reports the
   cost before saving the file. The image tab records it immediately. Chat records the agent loop's
   usage even if saving the reply or linking the file fails.
3. The tool returns `{ fileId }`. Chat links that file to the assistant message and shows the tool result
   in AI activity. The model places the image using `![description](attachment://<fileId>)`.
4. A reply can show several uploads and generated images from the conversation, even without a new
   tool call. Chat resolves only image IDs linked to current messages, including live tool results.
   Generated images show an AI marker by default. Uploads and stored originals stay unmarked.

## Custom chats and shared chats

Assistants, characters and learning scenarios have the option `isImageGenerationEnabled`, off by default.
Characters and learning scenarios also store `imageGenerationLimit`, a `NOT NULL` column. A new
character or learning scenario gets 5 from `DEFAULT_IMAGE_GENERATION_LIMIT`, set in the code and not in the
database. Duplicating or taking over a template copies both values.

The tool is offered when the feature toggle is on, the option is on and the federal state has an image model
(`resolveCustomChatImageGeneration`). The prompt tells the LLM what applies: images are not possible,
the limit is used up, or how many images are left. The help assistant never gets the tool.

- **Limit:** applies per session to characters and learning scenarios. A session is one student's shared chat
  (`sharedSessionId`) or one conversation of a teacher. Assistants have no limit.
- **Counting:** there is no counter. Each stored assistant answer with a `generate_image` call is one attempt,
  failed calls included (`countImageGenerationAttempts`). The count uses the full stored messages, not the
  shortened history. A regenerated answer replaces the old one and gets a new attempt.
- **Reference images:** only images of the own conversation or session. Files that the teacher attached to the
  custom chat are filtered out in `buildTools`.
- **Costs:** a shared chat bills the owner teacher's API key and counts in the token volume of the shared
  chat, like other usage of that chat.
- **Storage in shared chats:** generated images are files without a user (`userId` is `null`), linked to the
  session and to the answer. Reference images and image URLs go through `verifySharedChatFileAccess`, so
  another session or the public cannot load them. The cleanup of expired shared chats
  (`cleanupExpiredSharedChatFiles`) deletes them with the other files of the session.
- **Display:** students get the fullscreen view and the AI marker switch like in the normal chat. The choice is
  kept in memory only, so the marker is back after a reload. Shared chats have no message download.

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
