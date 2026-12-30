# TD-1740: Fullscreen view for chat images

## Objective

Users who work with images in AIS.chat want to look at an image in full size and copy or download it from there. For AI-generated images they also want to decide whether the AI label („KI-Kennzeichnung“) stays on the image before reusing it.

## Scope

- In scope:
  - A fullscreen view for AI-generated images in the chat history, with copy, download, an AI-label switch and close. These images appear in normal chats, in custom chats where the teacher enabled image generation, and in shared chats of such custom chats (see [Image generation in custom chats and shared chats](custom-chat-image-generation.md)).
  - A fullscreen view for images that users uploaded and sent in any chat (normal chats, custom chats and shared chats), with copy, download and close.
  - A fullscreen view on the image generation page for the generated result image (with the AI-label switch) and for the attached input images (copy, download and close only).
  - Applying the per-image AI-label choice to chat history, image actions, reply copy and Word downloads of a reply or the whole conversation during the current page session.
- Out of scope:
  - Storing the AI-label choice. A reload restores the label on every image.
  - One AI-label switch for the whole chat.
  - A notice about the duty to label AI-generated content when the label is switched off.
  - Images that are still in the chat input and haven't been sent yet.
  - Avatars of custom chats. The story only covers images in conversations.
  - Zoom, pan, rotate, or browsing between images inside the fullscreen view.
  - Changing the AI marker on separately generated documents. These retain the marker under TD-1711 AC-28.

## Acceptance criteria

### Open and layout

- AC-1: In the chat history, each AI-generated image shows a fullscreen button at its top right. Clicking the button or the image opens the fullscreen view of that image.
- AC-2: In normal, custom and shared chats, clicking an uploaded image after it has been sent opens it in fullscreen. For small uploads, the whole thumbnail is a focusable button that opens with Enter or Space and has no separate fullscreen icon.
- AC-3: On the image generation page, clicking the generated result image or its fullscreen button, or one of the attached input images, opens the fullscreen view of that image.
- AC-4: In the fullscreen view, the whole image is visible without page or dialog scrollbars, at the largest size that fits the window and keeps its aspect ratio. This holds for portrait, landscape and square images, and when the window is resized.

### Actions

- AC-5: For an AI-generated image (in the chat or on the image generation page), the fullscreen view shows **Bild kopieren**, **Bild herunterladen**, the **KI-Kennzeichnung** switch and a close button (X).
- AC-6: For an uploaded image or an image generation input image, the fullscreen view shows **Bild kopieren**, **Bild herunterladen** and the close button (X), and no AI-label switch.
- AC-7: **Bild kopieren** puts the image shown in the fullscreen view on the clipboard and shows the existing success message. For a generated image, the copied image has the AI label if and only if the switch is on.
- AC-8: **Bild herunterladen** downloads the image shown in the fullscreen view as a file. For a generated image, the file has the AI label if and only if the switch is on.
- AC-9: If copying or downloading fails, the view stays open and shows the existing error message („Bild konnte nicht kopiert werden“ or „Bild konnte nicht heruntergeladen werden“).
- AC-10: Copy, download and the AI-label switch are disabled until the image in the fullscreen view has loaded. If the unmarked image is visible and the marked version is unavailable, copy and download work while the switch stays disabled.

### AI label

- AC-11: When the page loads, every generated image in the chat history shows the AI label, and its switch is on the first time its fullscreen view opens. Reopening the view later shows the image's current choice, not the default.
- AC-12: Switching the AI label off in the fullscreen view removes the label from that image in the view and, after closing, from that image in the chat history. Other generated images in the same chat keep their label.
- AC-13: Switching the AI label back on restores it on that image in the view and in the chat history.
- AC-14: After the AI label of a chat image is switched off, these all contain that image without the label, and other generated images with their label:
  - **Antwort kopieren** for the reply that contains the image
  - the DOCX download of that reply
  - the DOCX download of the whole chat
- AC-15: Reloading the page shows every generated image with the AI label again.
- AC-16: On the image generation page, the switch in the fullscreen view and the existing **KI-Kennzeichnung** switch under the image always show the same state. Changing either one updates the image, copy and download in both places.
- AC-19: If the AI label cannot be applied on the image generation page, both views show the original image with the switch off and disabled. The choice for other versions stays unchanged.

### Close and keyboard

- AC-17: The fullscreen view closes when the user clicks X, clicks anywhere outside the image and the action bar, or presses Escape. Clicking the image or the action bar doesn't close it.
- AC-18: Using only the keyboard, the user can open the fullscreen view from the fullscreen button and then reach every action in it. While the view is open, focus stays inside it. After it closes, focus returns to the element that opened it.

## Requirements and impact

- **Non-functional requirements:**
  - Keyboard operation and focus handling (AC-18).
  - The view is announced as a dialog with an accessible name. Every button has an accessible label, and all texts in the view follow the page's language (German by default; shared chats may use another).
  - The image uses the same alternative text as in the chat or on the image generation page.
  - The view works on mobile, tablet and desktop (AC-4).
  - The fullscreen image may be loaded in higher resolution than the thumbnail, within the existing limit for scaled images.
- **Data model:** No new stored data. The AI-label choice lives only in the open page (AC-15). No change to the App DB or the API DB.
- **Interfaces and errors:**
  - Affected surfaces:
    - chat history in normal chats and custom chats
    - shared chats (`/ua`)
    - the image generation page, including saved image generation conversations
  - Errors use the existing toast messages (AC-9).
  - The image request uses the existing authorization for each surface. Files the viewer may not access stay inaccessible, and the view shows the existing failure state instead of the image.
  - No public API changes.
- **Access control:**
  - The view only shows images the viewer can already see in the chat or on the page.
  - In shared chats, images load through the shared-chat-scoped image access. Anonymous viewers must not gain access to files beyond that chat.
- **Side effects:** None. No usage or token costs, and no messages are changed.
- **Other criteria:**
  - Generated chat images exist in normal chats and in custom chats and shared chats with image generation enabled. Students in a shared chat get the same fullscreen view and the same AI-label switch as teachers. The choice is not stored, so a reload restores the label on every image.
  - Every surface uses the same view.
  - The label baked into copies and downloads matches the label shown in the view.
- **Tests:**
  - For each kind of image, check how the view opens and which actions it shows (AC-1 to AC-6).
  - Check that the view fits portrait, landscape and square images without scrollbars (AC-4).
  - Check the copy and download results with the label on and off (AC-7, AC-8).
  - Check that copy and download show an error when they fail (AC-9).
  - Check how the label behaves for each image in the chat history, in copy and DOCX of a reply, in the DOCX of the whole chat, and after a reload (AC-11 to AC-15).
  - Check that both switches on the image generation page stay in sync (AC-16).
  - Check every way to close the view, and that a click on the image or action bar doesn't close it (AC-17).
  - Check keyboard and focus behavior (AC-18).
  - Check that a generated image in a shared chat opens in fullscreen, offers the switch, and that copy and download follow the switch.
  - Negative case: an anonymous shared-chat viewer can't open images from outside that chat.
- **Documentation impact:** Explain the per-image choice and the separate document tool in the [chat image concept](../docs/concepts/chat-image-generation.md).

## Decisions

- The AI-label switch applies to one image at a time and can be switched back on. This matches the image generation page, and the label stays on images the user hasn't looked at.
- The following actions and views use the same label choice for that image during the session:
  - chat history
  - copy and download of the image
  - **Antwort kopieren**
  - DOCX of a single reply
  - DOCX of the whole chat

  This updates AC-10 of [Image generation in the chat](chat-image-generation.md). The separate document tool always includes the label.

- Uploaded images get the fullscreen view in every chat where they appear, including shared chats.
- Generated images in shared chats get the fullscreen view with the AI-label switch, as in normal chats. A student may switch the label off for one image, as a teacher may.
- On the image generation page, the switch in the view and the switch under the image are one state. Input images also open in the fullscreen view, with copy and download only.
- Switching the label off shows no notice.
