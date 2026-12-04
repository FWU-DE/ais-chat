# 4. Building Block View

## 4.1 Level 1

Whitebox view of AIS.chat. The building blocks are logical modules. Most of their business logic is located in `packages/shared/src/<module>`; access to the LLM providers is located in `packages/ai-core`.

```mermaid
flowchart TB
    subgraph aischat [AIS.chat]
        auth[Authentication & Authorization]
        federalStates[Federal States]
        aiModels[AI Models]

        subgraph customChats [Custom Chats]
            characters[Characters]
            learningScenarios[Learning Scenarios]
            assistants[Assistants]
        end

        chat[Chat]
        imageGeneration[Image Generation]

        sharing[Sharing with Invite Code]
        templates[Templates]
        files[Files]
        weblinks[Weblinks]
        webSearch[Web Search]
        speech[Text-to-Speech]
        moderation[Moderation]
        billing[Billing]
        vouchers[Vouchers]
        observability[Observability]
    end

    auth --> federalStates
    federalStates --> aiModels
    customChats --> auth
    customChats --> chat
    customChats --> sharing
    customChats --> templates
    customChats --> files
    chat --> aiModels
    imageGeneration --> aiModels
    chat --> files
    chat --> weblinks
    chat --> webSearch
    chat --> speech
    chat --> moderation
    chat --> billing
    imageGeneration --> billing
    billing --> vouchers
```

| Building block                 | Responsibility                                                                                                                                                                                                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication & Authorization | Login via VIDIS (teachers) or Keycloak (admins), validation of the profile (federal state, school, role), assignment of the user to federal state and schools, session management and logout. Permission checks based on role, ownership and school. |
| Federal States                 | Creation and configuration of federal states: enabled features, design, mandatory teacher training, templates, budgets, chat retention period and the enabled AI models.                                                                             |
| AI Models                      | Configuration of the available models and retrieval of the models enabled for a federal state. Connects the LLM providers via Bifrost.                                                                                                               |
| Custom Chats                   | Umbrella term for characters, learning scenarios and assistants. Features such as attaching files, creating templates and sharing apply to all custom chats. Each can be created, edited, copied, used and shared within the school or community.    |
| Characters                     | Dialogue partners (personas) for students.                                                                                                                                                                                                           |
| Learning Scenarios             | Configured chats with a task description for students.                                                                                                                                                                                               |
| Assistants                     | Custom GPT-like chats for teachers' recurring tasks.                                                                                                                                                                                                 |
| Chat                           | Builds the system prompt, sends it to the selected AI model and streams the response to the client. Extends the context with attached files, weblinks and tool calls. Stores the conversation history.                                               |
| Image Generation               | Sends the prompt to an image generation model, stores the image and returns it to the client.                                                                                                                                                        |
| Sharing with Invite Code       | Shares learning scenarios and characters with students. Generates the invite code and grants unauthenticated users access to the shared chat within its time limit and budget.                                                                       |
| Templates                      | Creates templates from existing assistants, characters and learning scenarios: official templates enabled per federal state and community templates shared by teachers.                                                                              |
| Files                          | Upload, storage (S3) and text extraction of files attached to chats and custom chats.                                                                                                                                                                |
| Weblinks                       | Adds and removes weblinks to an entity, scrapes the web pages and extracts their content, including linked PDF documents.                                                                                                                            |
| Web Search                     | Web search and MUNDO media search as tools for the chat.                                                                                                                                                                                             |
| Text-to-Speech                 | Reads chat responses aloud.                                                                                                                                                                                                                          |
| Moderation                     | Checks content with a safety model and handles requests to suspend shared content that violates the terms of use.                                                                                                                                    |
| Billing                        | Stores the costs per user and federal state, calculates the current usage and converts it into token volume, the internal currency shown to users.                                                                                                   |
| Vouchers                       | Vouchers for token volume can be created for a federal state. Users redeem them to increase their budget.                                                                                                                                            |
| Observability                  | Metrics, tracing and logging.                                                                                                                                                                                                                        |
