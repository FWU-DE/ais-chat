# 6. Runtime View

The core flows of the chatbot. All AI requests are executed in-process via `@ais-chat/ai-core`; the chatbot does not use the public REST API (`apps/api`).

## Bifrost configuration check

The admin server sends the desired provider configuration to the sync service's `POST /v1/syncs/check` endpoint. The service compares its hash with the last successful sync and returns the run status and configuration state without writes or restarts; provider keys and hashes stay out of the browser.

## Login

Teachers log in via VIDIS using OpenID Connect. The flow is handled by Auth.js. The user profile is taken from the claims of the ID token.

```mermaid
sequenceDiagram
    actor Teacher
    participant Browser
    participant App as AIS.chat
    participant VIDIS
    participant DB as App DB

    Teacher->>Browser: Click login button
    Browser->>App: Start sign-in
    App-->>Browser: Redirect to VIDIS login page
    Browser->>VIDIS: Log in at identity provider
    VIDIS-->>Browser: Redirect to callback with authorization code
    Browser->>App: Callback with authorization code
    App->>VIDIS: Exchange code for tokens
    VIDIS-->>App: ID token with role, schools and federal state
    App->>App: Validate profile
    App->>DB: Load federal state
    alt Federal state not configured or profile invalid
        App-->>Browser: Redirect to login error page
    else
        App->>DB: Create or update user with schools and federal state
        App-->>Browser: Set encrypted session cookie (JWT) and redirect to home page
    end
```

The session is a stateless encrypted JWT cookie. Access to the product is checked on each request, e.g. whether a mandatory teacher training is required by the federal state. Logout and backchannel logout are described in [authentication-and-authorization.md](concepts/authentication-and-authorization.md).

Code: `apps/chat-bot/src/auth/`

## Chat Message

The assistant can call tools such as web search, web scraping, file retrieval and the calculator
before it answers. The agent loop runs in all chat types. Normal chats can also offer image
generation when the federal state has enabled the feature and configured an image model.
Custom chats offer it only if the teacher enabled the option on the assistant, character or
learning scenario. See [Chat image generation](concepts/chat-image-generation.md).

```mermaid
sequenceDiagram
    actor Teacher
    participant App as AIS.chat
    participant DB as App DB
    participant LLM as LLM provider
    participant Tools

    Teacher->>App: Send message
    App->>DB: Check budget
    App->>DB: Insert user message
    App->>App: Ingest attached weblinks (if not yet ingested)
    App->>DB: Load chat history
    App->>LLM: Safety check of user input
    opt General chat
        App->>DB: Load personal context
    end
    loop Agent loop
        App->>LLM: Request completion with available tools
        LLM-->>App: Stream text or tool calls
        App-->>Teacher: Stream response
        opt Tool calls
            App->>Tools: Execute tool calls
            Tools-->>App: Tool results
        end
    end
    App->>DB: Insert tool and assistant messages
    App->>DB: Insert costs
```

- **Budget:** the request is rejected if the user's monthly budget is used up.
- **Personal context:** in the general chat, the teacher's personal context is loaded for every message and added to the system prompt if the feature toggle and the context toggle are on. It is never used in custom chats or shared chats.
- **Model fallback:** if the selected model is unavailable, a configured fallback model is used.
- **Agent loop limits:** the number of iterations and tool calls per iteration is limited. In the last iteration, tools are disabled to force a final answer.
- **Costs:** the costs of each model call and tool call are stored per user and conversation.

Code: `sendChatMessage` in `apps/chat-bot/src/app/api/chat/chat-service.ts`, `runAgentLoop` in `packages/ai-core/src/chat/agent-loop.ts`

## Personal Context Generation

A teacher generates a suggestion for the personal context in the settings dialog.

```mermaid
sequenceDiagram
    actor Teacher
    participant App as AIS.chat
    participant DB as App DB
    participant LLM as Strong auxiliary model

    Teacher->>App: Kontext generieren (current text)
    App->>DB: Check budget
    App->>DB: Load own messages of general and assistant chats started in the last 90 days
    App->>LLM: Generate suggestion (current text, chats, 20,000 character limit)
    opt Suggestion too long
        App->>LLM: Shorten once
    end
    App-->>Teacher: Suggestion
    Teacher->>App: Autosave suggestion (only if the dialog is still open)
    App->>DB: Save personal context
```

- **Not saved by the server:** the generation only returns the suggestion; closing the dialog during generation drops it.
- **Costs:** billed to the federal state's API key, not counted in the teacher's budget.

Code: `generatePersonalContext` in `packages/shared/src/personal-context/personal-context-generation-service.ts`. See [personal-context.md](concepts/personal-context.md).

## Shared Chat

Students use learning scenarios and characters shared by a teacher via invite code. They do not log in. The browser generates an anonymous session ID that is kept in the session storage.

```mermaid
sequenceDiagram
    actor Student
    participant App as AIS.chat
    participant DB as App DB
    participant LLM as LLM provider

    Student->>App: Send message with invite code and session ID
    App->>DB: Load shared chat and teacher
    App->>App: Check that sharing is active and not expired
    App->>DB: Check budget cap of the share and the teacher's budget
    App->>DB: Insert message into anonymous conversation
    App->>LLM: Agent loop (same as chat message)
    LLM-->>App: Stream response
    App-->>Student: Stream response
    App->>DB: Insert tool and assistant messages
    App->>DB: Insert costs (billed to the teacher)
```

If the teacher enabled image generation, students can create images in the session. Characters and learning
scenarios cap them per session; images are stored as session files and are only readable in that session.
See [Chat image generation](concepts/chat-image-generation.md#custom-chats-and-shared-chats).

Code: `apps/chat-bot/src/app/api/character/`, `apps/chat-bot/src/app/api/learning-scenario/`, `apps/chat-bot/src/app/api/shared-chat/`

## RAG Ingestion

Attached files and weblinks are split into chunks, embedded and stored in PostgreSQL with pgvector.

```mermaid
flowchart LR
    file[File] -->|text extraction| text[Text]
    weblink[Weblink] -->|web scraping| text
    text --> chunking[Chunking]
    chunking --> embedding[Embedding]
    embedding --> db[(PostgreSQL / pgvector)]
```

- **Files** are ingested at upload time. The original file is stored in S3.
- **Weblinks** are ingested the first time they are used in a chat. Already ingested URLs are reused.

Code: `apps/chat-bot/src/app/api/file-operations/`, `apps/chat-bot/src/app/api/rag/`

## RAG Retrieval

Retrieval is a tool the LLM can call during the agent loop.

```mermaid
flowchart LR
    query[Search query from LLM] --> embedding[Embedding]
    embedding --> search[Vector search filtered by attached files and links]
    search --> result[Chunks returned as tool result]
```

If the attached sources have only a few chunks, all of them are returned without a vector search. A second tool returns the entire text of a file.

Code: `apps/chat-bot/src/app/api/chat/tools/retrieve-text-chunks-tool.ts`, `retrieve-entire-file-tool.ts`
