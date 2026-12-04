# 3. Context and Scope

AIS.chat is an AI chatbot for schools. Teachers use it in their daily work, e.g. to prepare lessons, create worksheets or define tasks. Students use it to work on tasks set by their teachers.

## System Context

```mermaid
flowchart LR
    teacher([Teacher])
    student([Student])
    admin([Administrator])
    external([External system])

    system[AIS.chat]

    vidis[VIDIS]
    keycloak[Keycloak]
    llm[LLM providers<br/>Azure, IONOS, Google]
    linkup[Linkup]
    mundo[MUNDO]
    broker[Message broker]
    monitoring[Sentry / OpenTelemetry]
    github[GitHub]

    teacher -->|uses web app| system
    student -->|uses shared chat via invite code| system
    admin -->|configures via admin app| system
    external -->|REST API with API key| system

    system -->|teacher login via OIDC| vidis
    system -->|admin login via OIDC| keycloak
    system -->|LLM, image, speech, moderation requests| llm
    system -->|web search| linkup
    system -->|media search| mundo
    system -->|events| broker
    system -->|errors and metrics| monitoring
    github -->|builds and publishes container images| system
```

## Users

| User            | Description                                                                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Teacher         | Logs in via VIDIS and uses the web app. Creates content such as assistants, dialogue partners and learning scenarios and shares them with students.        |
| Student         | Does not log in. Gets temporary access to a shared chat via an invite code from a teacher.                                                                 |
| Administrator   | Logs in to the admin app via Keycloak and configures the system, e.g. enables LLMs and features per federal state, manages API keys and creates templates. |
| External system | Integrates LLMs via the public, OpenAI-compatible REST API (`apps/api`). Access requires an API key.                                                       |

## Part of the System

Everything in this repository belongs to the system:

| Component                          | Description                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| AIS.chat (`apps/chat-bot`)         | Web app for teachers and students.                                                    |
| Admin (`apps/admin`)               | Configuration UI for administrators.                                                  |
| API (`apps/api`)                   | Public REST API that provides a uniform interface to the LLMs of different providers. |
| Calculator (`services/calculator`) | Sandboxed calculation service used by the chatbot's math tool.                        |

The system also relies on the following services, which are operated together with it: PostgreSQL, Valkey, S3-compatible object storage, the LLM gateway Bifrost, Crawl4AI (web page scraping), Xberg (text extraction from files) and Gotenberg (PDF rendering).

## Not Part of the System

### Neighbouring Systems

| System                 | Description                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VIDIS                  | OpenID Connect provider for teachers. VIDIS does not manage users itself but acts as a gateway to the identity providers of the federal states and schools.                       |
| Keycloak               | Identity provider for administrators. VIDIS has no own users or roles, so administrators are managed only here.                                                                   |
| LLM providers          | Azure, IONOS and Google (Vertex AI) provide the LLMs, as well as image generation, text-to-speech and content moderation. Azure and IONOS use API keys, Google a service account. |
| Linkup                 | Web search provider.                                                                                                                                                              |
| MUNDO                  | Educational media library, used for media search.                                                                                                                                 |
| Message broker         | Receives events from the chatbot (e.g. new messages, exceeded budgets) via RabbitMQ. The consumers are not part of the system.                                                    |
| Sentry / OpenTelemetry | Error tracking and metrics.                                                                                                                                                       |
| GitHub                 | Hosts the open-source code. GitHub Actions check, build and publish the container images.                                                                                         |

### Other Related Systems

- Support ticket system
- System monitoring (Uptime Kuma)
- AIS.chat landing page (WordPress)
- Deployment and infrastructure: these are maintained in a separate, non-public repository and are not documented here.
