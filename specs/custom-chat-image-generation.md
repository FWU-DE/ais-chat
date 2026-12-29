# Image generation in custom chats and shared chats

Follow-up to [Image generation in the chat (TD-1711)](chat-image-generation.md), which is shipped and covers the normal chat only.

## Objective

Teachers can allow image generation in an assistant, a character or a learning scenario and cap how many images one session may create. Students in a shared chat and teachers using the assistant can then create images in the conversation. The costs go to the teacher's budget.

## Terms

This spec uses the terms from the [glossary](../docs/09-glossary.md), the terms from the [TD-1711 spec](chat-image-generation.md#terms) (image generation tool, generated image, reference image, answer, message download, conversation download, generated document) and these:

- **Image generation option:** the setting of an assistant, character or learning scenario that allows image generation in it. The UI label is **Bildgenerierung**.
- **Image limit:** the optional maximum number of image generation attempts per session, set together with the option.
- **Session:** one student's conversation in a shared chat (identified by its `sharedSessionId`, kept in the student's browser), or one conversation of a logged-in teacher with an assistant, character or learning scenario.
- **Image generation attempt:** every call of the image generation tool in a session, whether it succeeds or fails.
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
  - Showing students how many generated images are left. - A limit per student across sessions, or a limit across all sessions of one shared chat.
  - Choosing a model or style, and more than one image generation per answer.
  - Changes to the budgets and to the token volume of shared chats.

## Acceptance criteria

### Setting in the editor

- AC-1: Given the feature toggle `isImageGenerationEnabled` is `true`, the editor of an assistant, a character and a learning scenario shows the option **Bildgenerierung**, switched off by default.
- AC-2: Given the feature toggle is `false` or missing, the editors of an assistant, a character and a learning scenario show neither the option nor the image limit.
- AC-3: Given the option is switched on, the editor shows the field for the image limit. The field is empty by default, which means no limit.
- AC-4: Given the image limit is not empty, it must be a whole number of at least 1. Otherwise saving fails, the editor shows a validation message at the field, and nothing is saved.
- AC-5: After the release, every existing assistant, character and learning scenario has the option switched off.
- AC-6: Duplicating an assistant, a character or a learning scenario, or taking one over from a school, community or official template, copies the option and the image limit.

### Availability

- AC-7: Given the feature toggle is `true`, the federal state has an image model, and the option is switched on, the image generation tool is offered to the LLM in the chat with that custom chat. This holds for a student in a shared chat and for a logged-in teacher. In a shared chat, the federal state is the one of the owner teacher.
- AC-8: Given the option is switched off, the image generation tool is not offered to the LLM. The chat works as before, and asking for an image creates no generated image.
- AC-9: Given the feature toggle is `false` or missing, the image generation tool is not offered to the LLM, even if the option is switched on. The chat works as before, and asking for an image creates no generated image.
- AC-10: Given the federal state has no image model, the image generation tool is not offered to the LLM, even if the option is switched on. The chat works as before, and asking for an image creates no generated image.
- AC-11: Changing the option, the image limit or the feature toggle applies from the next message on, including in sessions that are already running.

### Image limit

- AC-12: Given the image limit is `n` and the session has fewer than `n` image generation attempts, the image generation tool is offered to the LLM.
- AC-13: Given the image limit is `n` and the session has `n` image generation attempts, the image generation tool is not offered to the LLM. The LLM is told that the limit for this session is used up. Asking for an image creates no generated image.
- AC-14: Given the image limit is empty, the number of image generation attempts is not capped. Each answer still allows one generated image at most (TD-1711 AC-13).
- AC-15: Image generation attempts are counted per session. A new session starts with zero attempts, and sessions don't affect each other.
- AC-16: Image generation attempts in an answer that is later regenerated still count.
- AC-17: Given the teacher changes the image limit, the attempts already counted stay. A limit below the number of attempts means the image generation tool is not offered.
- AC-18: Given the image limit is `n` and the session has `k` attempts with `k` below `n`, the LLM is told that `n - k` image generations are left in this session.
- AC-19: Given the feature toggle is `true` and the option is switched off, the LLM is told that images cannot be created in this chat. This differs from AC-13, where the LLM is told that the limit is used up. Given the feature toggle is `false` or missing, the LLM gets no information about image generation.

### Generation and display

- AC-20: Where the image generation tool is offered, generating images, showing them in the answer, the aspect ratio, the one-generation-per-answer rule and failure handling behave as in TD-1711 AC-5 to AC-14.
- AC-21: In a shared chat, the reference images are the images of the student's session, up to 4 per call. Images attached by the teacher to the custom chat are not reference images. A call with a file ID from another session or from another source fails. Nothing is created and nothing is charged.
- AC-22: In the chat of a logged-in teacher, a generated image has the fullscreen view with the AI-label switch, with the behavior of the [fullscreen spec](image-fullscreen.md) (AC-1, AC-5, AC-7, AC-8, AC-11 to AC-15).
- AC-23: In a shared chat, a generated image has no fullscreen button and doesn't open in fullscreen. Nobody can switch the AI marker off, so the image always has the marker.
- AC-24: In a chat where the image generation tool is offered, including a shared chat, the AI activity shows a "Bild generiert" step as in TD-1711 AC-18 and AC-19, also after a page reload.
- AC-25: A generated image of a shared chat can only be loaded in the session it was created in. Other sessions and the public get no access.

### Message actions and exports

- AC-26: For an answer with a generated image in these chats, **Copy**, **Message download**, **Regenerate** and **Read aloud** behave as in TD-1711 AC-23 to AC-26. In the chat of a logged-in teacher, they use the current AI-label choice of each image, as in the fullscreen spec (AC-14). In a shared chat, they always include the AI marker.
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
  - **App DB.** The number of image generation attempts per session is stored so that it survives a reload and a regenerated answer (AC-16).
  - Generated images of shared chats are stored as session files and are not tied to a logged-in user.
  - Usage goes to the existing usage tables of the App DB and the existing image usage tracking table of the API DB. A migration is needed. Schema design is left to the plan.
- **Interfaces and errors:**
  - Changes the editors of assistants, characters and learning scenarios, the chat of a logged-in teacher with these custom chats, the shared chat and its AI activity.
  - No public API changes.
  - Validation errors in the editor: AC-4. Chat errors: as TD-1711 AC-13, AC-14, AC-17 and AC-19, shown by the LLM in the answer.
- **Access control:**
  - Only the owner of an assistant, character or learning scenario can change the option and the limit, as for the other settings.
  - Students can neither change the settings nor influence the limit. They only see images of their own session (AC-21, AC-24).
  - The gate is decided from the owner teacher's settings and federal state each time the tool list is built.
- **Side effects:**
  - An external call to the image provider.
  - Usage is billed and reported through the existing usage events. Shared chats report it as anonymous usage.
- **Other criteria:**
  - TD-1711 AC-3 (no tool in a custom chat) stays true for custom chats with the option switched off. AC-7 replaces it for custom chats with the option switched on.
  - Teachers using the custom chat in their own chat get the same behavior as students, with the limit per conversation.
- **Existing code to extend:** the image generation tool builder and its once-per-answer rule, the tool list built for chats, the chat services for assistants, characters and learning scenarios, the shared-chat file and conversation services, and the editors of these custom chats.
- **Tests:** availability for each combination of toggle, option and image model (AC-7 to AC-10); the limit with and without regeneration (AC-12 to AC-17); information passed to the LLM (AC-13, AC-18, AC-19); validation of the limit (AC-4); access to images from a foreign session (AC-21, AC-24); billing and budget behavior for success and failure (AC-28 to AC-31); unchanged behavior of the normal chat.
- **Documentation impact:** update [Chat image generation](../docs/concepts/chat-image-generation.md) (custom chats, shared chats, limit, session files) and the shared chat parts of the [runtime view](../docs/06-runtime-view.md). Mention in the TD-1711 spec or concept doc that custom chats are now covered by this spec. The scope of the [fullscreen spec](image-fullscreen.md) says generated images only appear in normal chats. Update it to include generated images in the chats of logged-in teachers with custom chats. Shared chats stay without the fullscreen view and the switch for generated images. No user guide changes.

## Decisions

- Each image generation attempt counts, successful or failed. The limit is technically enforced by not offering the tool once it is used up, not by a prompt instruction.
- The limit is optional. Without a limit, the shared chat's token volume and the teacher's budget cap the costs.
- The limit applies per session. A student who starts a new session (for example by clearing the browser storage or using another browser) starts with zero attempts. The token volume of the shared chat still caps the total costs.
- Attempts in regenerated answers count, so regenerating can't be used to get around the limit.
- Assistants use the same option and limit as characters and learning scenarios. The costs go to the budget of the teacher who uses the assistant, and the limit applies per conversation.
- Prompts and reference images get no additional safety check in shared chats, identical to the normal chat in TD-1711.
- The option is a property of the custom chat and applies wherever it runs: for students in a shared chat and for the teacher in a logged-in chat.
- The image limit and the option can only be set while the feature toggle is `true`. If the toggle is later turned off, stored values stay but have no effect (AC-9).
- Students cannot use the teacher's attached images as reference images (AC-21).
- In the chat of a logged-in teacher, the fullscreen view and the AI-label switch work as in normal chats (AC-22). In shared chats, generated images have neither, and the marker always stays (AC-23).
- When the feature toggle is `true` and the option is off, the LLM is told that images cannot be created, so it can tell "not enabled" from "used up" (AC-19). This changes the system prompt of every custom chat in federal states with the toggle on.
- The image limit has no maximum, only a minimum of 1 (AC-4).
- Students learn about the remaining count only from the LLM's answer (AC-18). The UI doesn't show it (see scope).
