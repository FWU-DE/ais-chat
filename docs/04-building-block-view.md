# 4. Building Block View

## 4.1 Apps and Packages

The repository is a Turborepo monorepo. Apps are deployable; packages are libraries used by the apps.

```mermaid
flowchart TB
    subgraph apps [Apps]
        chatbot["apps/chat-bot<br/>Next.js"]
        admin["apps/admin<br/>Next.js"]
        api["apps/api<br/>Fastify"]
    end

    subgraph packages [Packages]
        ui["packages/ui<br/>shadcn/ui components"]
        shared["packages/shared<br/>App DB, services"]
        aicore["packages/ai-core<br/>LLM access, billing"]
        apidb["packages/api-database<br/>API DB"]
        sharedcore["packages/shared-core<br/>framework-agnostic utils"]
    end

    chatbot --> ui
    chatbot --> shared
    chatbot --> aicore
    admin --> ui
    admin --> shared
    admin --> apidb
    api --> aicore
    api --> apidb
    shared --> aicore
    shared --> apidb
    aicore --> apidb
    apidb --> sharedcore
    shared --> sharedcore
```

| Building block          | Responsibility                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `apps/chat-bot`         | Web app for teachers and students: pages, server actions, route handlers (`src/app/api/`), chat and tool logic.        |
| `apps/admin`            | Admin UI. `src/app/ais-chat-app/` configures the chatbot (App DB), `src/app/(telli-api)/` configures the API (API DB). |
| `apps/api`              | Public OpenAI-compatible REST API (`/v1/chat/completions`, `/v1/models`, …) with API key authentication.               |
| `packages/shared`       | App DB schema and access functions (`src/db/`) and the business logic services used by chatbot and admin.              |
| `packages/ai-core`      | Provider-independent access to LLMs (chat, agent loop, images, speech, embeddings, safety) and billing per API key.    |
| `packages/api-database` | API DB schema and access functions: projects, API keys, models, provider keys, usage.                                  |
| `packages/bifrost`      | DB-independent Bifrost management clients, configuration DTOs and sync API schemas.                                    |
| `packages/shared-core`  | Code used by all apps: crypto, metrics, Zod schemas, Sentry scrubbing.                                                 |
| `packages/ui`           | Shared UI components (shadcn/ui) and theme.                                                                            |
| `services/calculator`   | Sandboxed calculation service used by the math tool.                                                                   |
| `services/mock-llm`     | Mock LLM for e2e tests, not deployed.                                                                                  |

## 4.2 Where Code Belongs

| Code                                                      | Location                                                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Pages, components, server actions, route handlers         | `apps/<app>/src/app/`, `apps/<app>/src/components/`                                                     |
| Business logic (validation, authorization, orchestration) | Services in `packages/shared/src/<module>/*-service.ts`                                                 |
| Database access of the App DB                             | `packages/shared/src/db/functions/` (functions prefixed `db`)                                           |
| Database access of the API DB                             | `packages/api-database/src/functions/`                                                                  |
| LLM provider calls, model selection, billing per API key  | `packages/ai-core/src/`                                                                                 |
| Chat tools                                                | `apps/chat-bot/src/app/api/chat/tools/` (see [tool-calls.md](concepts/tool-calls.md))                   |
| Code used by all apps without framework dependencies      | `packages/shared-core/src/`                                                                             |
| Schema changes                                            | Schema in the DB package, then generate a migration (see [AGENTS.md](../AGENTS.md#database-management)) |

A typical request goes through these layers:

```mermaid
flowchart LR
    ui["Page / component"] --> action["Server action or<br/>route handler"]
    action -->|auth| service["Service<br/>packages/shared"]
    service --> dbfn["DB functions"]
    service --> aicore["ai-core"]
    dbfn --> db[(App DB)]
    aicore --> apidb[(API DB)]
    aicore --> bifrost["Bifrost"]
```

Server actions authenticate the user and delegate to a service via `runServerAction` (see [error-handling.md](concepts/error-handling.md)). Services validate input, check permissions (see [authentication-and-authorization.md](concepts/authentication-and-authorization.md)) and call the DB functions.

## 4.3 Functional Modules

Most functional modules have a folder in `packages/shared/src/`; chat-specific logic is located in `apps/chat-bot/src/app/api/`.

| Module                  | Responsibility                                                                                                                               | Code                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Auth                    | Login via VIDIS (teachers) or Keycloak (admins), sessions, permission checks.                                                                | `shared/src/auth`, `chat-bot/src/auth`, `admin/src/auth`                                  |
| Federal states          | Configuration per federal state: feature toggles, design, budgets, chat retention, mandatory training, API key (and thereby enabled models). | `shared/src/federal-states`                                                               |
| LLM models              | Models available to a federal state, static model roles (default, fallback, auxiliary, safety, …).                                           | `shared/src/llm-models`, `ai-core/src/models`                                             |
| Chat                    | System prompt, agent loop with tools, streaming, conversation history, title generation.                                                     | `chat-bot/src/app/api/chat`, `shared/src/conversation`, `ai-core/src/chat`                |
| Assistants              | Chats with custom instructions for teachers' recurring tasks.                                                                                | `shared/src/assistants`                                                                   |
| Characters              | Personas that students talk to.                                                                                                              | `shared/src/characters`                                                                   |
| Learning scenarios      | Chats with a task for students.                                                                                                              | `shared/src/learning-scenarios`                                                           |
| Sharing                 | Sharing of characters and learning scenarios with students via invite code, time limit and budget cap.                                       | `shared/src/sharing`, `shared/src/shared-chat`                                            |
| Templates               | Official templates per federal state and community templates shared by teachers.                                                             | `shared/src/official-templates`, `shared/src/community-templates`, `shared/src/templates` |
| Files and RAG           | Upload to S3, text extraction, chunking, embeddings, retrieval.                                                                              | `shared/src/files`, `chat-bot/src/app/api/file-operations`, `chat-bot/src/app/api/rag`    |
| Web search and scraping | Web search, MUNDO media search, web page scraping.                                                                                           | `shared/src/web-search`, `chat-bot/src/app/api/web-scraper`                               |
| Image generation        | Image generation with an image model.                                                                                                        | `shared/src/image-generation`, `ai-core/src/images`                                       |
| Speech                  | Text-to-speech (see [text-to-speech.md](concepts/text-to-speech.md)).                                                                        | `shared/src/speech`, `ai-core/src/speech`                                                 |
| Budget and usage        | Usage tracking, monthly budgets, vouchers, conversion into token volume.                                                                     | `shared/src/users`, `shared/src/vouchers`, `ai-core/src/api-keys`                         |
| Moderation              | Safety check of user input, reporting and suspension of shared content.                                                                      | `ai-core/src/safety`, `shared/src/suspension`                                             |
| Maintenance             | Cleanup of expired conversations and unused data, popularity ranking (see [ADR-010](adrs/adr-010-scheduled-tasks.md)).                       | `shared/src/cleanup`, `shared/src/popularity`                                             |

## 4.4 Runtime Services

Besides the apps, the following services are operated together with AIS.chat. They are started locally with `devops/docker/docker-compose.local.yml`.

| Service               | Purpose                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL (pgvector) | App DB and API DB, including embeddings                                                                                                              |
| Valkey                | Session block list, model circuit breaker                                                                                                            |
| S3-compatible storage | Uploaded files and generated images                                                                                                                  |
| Bifrost               | AI gateway to the LLM providers (see [ADR-008](adrs/adr-008-ai-gateway.md))                                                                          |
| Bifrost sync          | Applies the admin app's provider configuration to Bifrost and rolls its pods when needed (see [service README](../services/bifrost-sync/README.md)). |
| Crawl4AI              | Web page scraping (see [web-scraping.md](concepts/web-scraping.md))                                                                                  |
| Xberg                 | Text extraction from documents (see [ADR-007](adrs/adr-007-document-extraction.md))                                                                  |
| Gotenberg             | PDF rendering for document generation                                                                                                                |
| Calculator            | Math tool                                                                                                                                            |
