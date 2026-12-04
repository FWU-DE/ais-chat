# 5. Runtime View

All AI requests of the chatbot are executed in-process via `@ais-chat/ai-core`. They do not use the public REST API (`apps/api`).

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

The session is a stateless encrypted JWT cookie. Access to the product is checked on each request, e.g. whether a mandatory teacher training is required by the federal state.

## Logout

```mermaid
sequenceDiagram
    actor Teacher
    participant Browser
    participant App as AIS.chat
    participant VIDIS
    participant Valkey

    Teacher->>Browser: Click logout button
    Browser->>App: Logout
    App-->>Browser: Redirect to VIDIS logout with ID token hint
    Browser->>VIDIS: Log out
    VIDIS-->>Browser: Redirect to logout callback
    Browser->>App: Logout callback
    App-->>Browser: Delete session cookies and redirect to login page

    Note over VIDIS,Valkey: Logout initiated by VIDIS (backchannel logout)
    VIDIS->>App: Logout token
    App->>App: Verify logout token
    App->>Valkey: Add session ID to block list
```

Every request with a session on the block list is rejected, so a logout at VIDIS also ends the session in AIS.chat.

## Chat Message

A chat message is processed by an agent loop: the LLM can call tools such as web search, web scraper, file retrieval or the calculator before it gives its final answer. This applies to all chats, including assistants, characters and learning scenarios.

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
- **Model fallback:** if the selected model is unavailable, a configured fallback model is used.
- **Agent loop limits:** the number of iterations and tool calls per iteration is limited. In the last iteration, tools are disabled to force a final answer.
- **Costs:** the costs of each model call and tool call are stored per user and conversation.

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

## RAG Retrieval

Retrieval is a tool the LLM can call during the agent loop.

```mermaid
flowchart LR
    query[Search query from LLM] --> embedding[Embedding]
    embedding --> search[Vector search filtered by attached files and links]
    search --> result[Chunks returned as tool result]
```

If the attached sources have only a few chunks, all of them are returned without a vector search. A second tool returns the entire text of a file.
