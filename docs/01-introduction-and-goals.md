# 1. Introduction and Goals

## Requirements Overview

AIS.chat is an AI chatbot for schools. It offers an easy entry into working with generative AI and is intuitive for a broad group of users. Teachers use it to build AI competence, to support their work inside and outside the classroom, and to teach students a reflective and critical use of AI.

The system must be secure and legally compliant, in particular with the GDPR and the EU AI Act. User data is processed pseudonymously.

### System Overview

The system consists of three deployable applications:

- **Chatbot** (`apps/chat-bot`): the web app for teachers and students. Only teachers log in; students access it through shared chats. It provides the chat interface, manages users, their settings and chat history, and tracks each user's budget.
- **Admin** (`apps/admin`): configuration UI for federal states, models, API keys and permissions.
- **API** (`apps/api`): a public, OpenAI-compatible REST API that gives other applications access to the LLMs. Budgets are configured and tracked per API key.

The chatbot and the API share the AI library `@ais-chat/ai-core`, which calls the LLM providers via the AI gateway Bifrost. The chatbot does not call the API over HTTP.

```mermaid
flowchart LR
    teacher([Teacher])
    student([Student])
    admin([Administrator])
    external([External application])

    subgraph aischat [AIS.chat]
        chatbot[Chatbot]
        adminApp[Admin]
        api[API]
        core["ai-core"]
    end

    providers[(LLM providers)]

    teacher --> chatbot
    student -->|shared chat via invite code| chatbot
    admin --> adminApp
    external -->|API key| api
    chatbot --> core
    api --> core
    core -->|via Bifrost| providers
```

### Features

| Feature            | Description                                                                                                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chat               | Chat with an LLM selected from a dropdown. Users can attach documents (e.g. PDF, DOCX, TXT, PPTX, XLSX) and images up to 20 MB, and include links whose content is fetched and passed to the model. Optional tools include web search, a calculator and text-to-speech.                                      |
| Shared chats       | Currently only teachers can log in. A teacher shares a learning scenario or dialogue partner with students via an invite code. Students can use the application without an account while the chat is shared, within a time limit and a budget cap set by the teacher. Teachers can stop sharing at any time. |
| Learning scenarios | Teachers configure a chat with a task description, documents and links, and share it with their students as a shared chat.                                                                                                                                                                                   |
| Dialogue partners  | Teachers create characters (personas with instructions, learning context and an opening message) for students to talk to, shared as a shared chat.                                                                                                                                                           |
| Assistants         | Teachers create assistants for their own recurring tasks (similar to Custom GPTs), e.g. administrative work. Assistants, dialogue partners and learning scenarios can be kept private or shared with the school, the community or via link.                                                                  |
| Image generation   | Teachers can generate images with AI. The feature can be enabled per federal state.                                                                                                                                                                                                                          |
| Help assistant     | A built-in assistant with an enriched system prompt answers questions about the application.                                                                                                                                                                                                                 |
| History            | The sidebar lists past chats. Chats are deleted after a retention period configured per federal state.                                                                                                                                                                                                       |

## Quality Goals

| Priority | Quality goal     | Motivation                                                                                                                                                                         |
| -------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Legal compliance | The system follows the GDPR and the EU AI Act. User data is pseudonymous and limited to what is needed; AI decisions and data sources can be explained to supervisory authorities. |
| 2        | Security         | Only authenticated clients can access the API, users can only access their own data, and the system is protected against common attacks such as SQL injection and CSRF.            |
| 3        | Usability        | The app is intuitive for non-technical users and meets accessibility requirements ([WCAG](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Understanding_WCAG)).         |
| 4        | Portability      | The system can be moved to another cloud environment with little manual effort. All components are delivered as container images and configured via environment variables.         |
| 5        | Maintainability  | The codebase can be extended and changed safely by a growing team.                                                                                                                 |
| 6        | Performance      | Chat responses stream quickly, also under load from many concurrent users.                                                                                                         |
