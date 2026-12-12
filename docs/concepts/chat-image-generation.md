# Chat Image Generation

The chat can create an image in a normal chat through the `generate_image` tool. The image appears
inside the answer, at the place the LLM refers to it. For the user-facing rules see
[specs/chat-image-generation.md](../../specs/chat-image-generation.md).

## Flow

```text
User asks for an image in a normal chat
→ LLM calls generate_image (prompt, optional aspectRatio, optional referenceFileIds)
→ tool calls generateImageWithBilling and reports usage through reportUsage
→ image is stored in S3 and in file_table with metadata { generatedImage: true }
→ tool result is { fileId }; the file is linked to the final assistant message
→ LLM writes ![…](attachment://<fileId>) where the image belongs
→ chat renders the image through /api/files/<fileId>/scaled-image, with the AI marker baked in
```

## Rules

- **Gate:** the tool is offered only in a normal chat (no character, learning scenario or assistant)
  when `isImageGenerationEnabled` is on and the federal state has an image model. The model is
  resolved once in `chat-service.ts`.
- **One call per answer:** the tool keeps a flag per request. A second call fails without
  generating, whether the first one succeeded or not.
- **References:** at most 4 file IDs, all images of the same conversation. The model must accept
  input images.
- **Charging:** a successful call reports its cost through `reportUsage` with zero tokens. A failed
  call is not charged.
- **File ID is the identifier:** images are referenced only by `attachment://<fileId>`, in tool
  arguments, results, answer text, exports and generated documents.

## Generated flag

Generated images are recognised by the flag in the file's `metadata`, not by where the file is
mentioned in the text. The flag is set once, when the chat tool saves the image. Exports and the
generated-document card read the flag to decide whether to bake in the AI marker. Uploaded images
never carry the flag and keep their plain URLs.

## AI marker

- On display the marker is baked into the image like on the image generation page: `GeneratedImage` in `components/chat/generated-image.tsx` shows the `bakeAiBadge` result of the full-size scaled image.
- In exports it is baked into the image: copy, the Word downloads and generated documents use
  `bakeGeneratedImageDataUrl` (`utils/files/generated-image-references.ts`), which draws the badge
  with `bakeAiBadge`.
- The stored image itself has no marker, so a generated image used as a reference does not carry
  the marker into the next image.

## Read aloud and copy

- Read-aloud text replaces each generated image with the label `common.generated-image-alt`
  ("Generiertes Bild") at its position (`utils/generated-image-text.ts`).
- Copy keeps the image in the rich clipboard content and drops the image reference from the plain
  text.

## Known gaps

- If the upload or the file insert fails after the provider succeeded, nothing rolls back.
- Shared chats return file lists without `metadata`, so generated images there get no marker in
  downloads.
- Copy prepares the rich clipboard content (scaling, baking the AI marker, encoding) inside the
  click handler before `clipboard.write`. Browsers that need transient user activation, such as
  Firefox and Safari, may reject the write when preparation takes long, and the user then gets the
  copy error toast. Plain-text copy is unaffected. Accepted for now; the follow-up is to pre-bake
  the image when the message renders, so the click does no asynchronous work
  (`utils/files/chat-clipboard.ts`, `components/common/clipboard-button.tsx`).
