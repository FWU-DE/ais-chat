# 5. Domain Model

AIS.chat uses two separate PostgreSQL databases:

| Database | Schema                                | Used by             | Content                                                      |
| -------- | ------------------------------------- | ------------------- | ------------------------------------------------------------ |
| App DB   | `packages/shared/src/db/schema.ts`    | chat-bot, admin     | Users, federal states, chats, custom chats, files, usage     |
| API DB   | `packages/api-database/src/schema.ts` | api, ai-core, admin | Projects, API keys, models, provider keys, usage per API key |

There are no foreign keys between the databases. The App DB references the API DB by ID only, e.g. `federal_state.api_key_id` → `api_key.id` and `character.model_id` → `llm_model.id`.

The diagrams show the core entities with their key attributes. Minor tables and columns are omitted; the schema files are the source of truth.

## 5.1 Users and Federal States

```mermaid
erDiagram
    federal_state ||--o{ user_entity : "has"
    user_entity ||--o| user_settings : "has"
    user_entity ||--o| user_permissions : "has"
    federal_state ||--o{ voucher : "issues"
    user_entity |o--o{ voucher : "redeems"

    federal_state {
        text id PK "e.g. DE-BY"
        uuid api_key_id "API DB api_key"
        int teacher_price_limit
        int student_price_limit
        int chat_storage_time "days"
        jsonb feature_toggles
        jsonb design_configuration
    }
    user_entity {
        uuid id PK "VIDIS sub"
        text federal_state_id FK
        enum user_role "teacher, student"
        text_array school_ids
    }
    user_settings {
        uuid user_id PK
        jsonb settings "speech defaults, personalContext"
    }
    user_permissions {
        uuid user_id PK
        jsonb permissions "e.g. createOfficialTemplates"
    }
    voucher {
        text code
        int increase_amount
        int duration_months
        enum status "created, redeemed, revoked"
    }
```

- A **federal state** is the tenant. It defines the budgets, enabled features (`feature_toggles`), design, chat retention and – via its API key – the available models.
- A **user** belongs to one federal state and one or more schools. Only pseudonymous IDs are stored (see [authentication-and-authorization.md](concepts/authentication-and-authorization.md)).
- The **user settings** are one JSON object per user, created on the first save. Besides the speech defaults it holds the **personal context** (`personalContext: { isEnabled, content }`, at most 20,000 characters), which the general chat adds to its system prompt when the feature toggle `isPersonalContextEnabled` and the context toggle are on. The JSON is merged only at the top level, so the personal context is always saved as a whole. The settings dialog saves all settings together through one action.

## 5.2 Custom Chats and Sharing

Assistants, characters and learning scenarios are called **custom chats**. They share the same structure: owner, instructions, attached files and links, sharing flags and a reference to the template they were copied from.

```mermaid
erDiagram
    user_entity ||--o{ assistant : "owns"
    user_entity ||--o{ character : "owns"
    user_entity ||--o{ learning_scenario : "owns"
    character ||--o{ shared_character : "shared as"
    learning_scenario ||--o{ shared_learning_scenario : "shared as"
    shared_character ||--o{ shared_chat_conversation : "used in"
    shared_learning_scenario ||--o{ shared_chat_conversation : "used in"
    shared_chat_conversation ||--o{ shared_chat_conversation_message : "contains"

    character {
        uuid id PK
        uuid user_id FK
        uuid model_id "API DB llm_model"
        text name
        text instructions
        bool is_school_shared
        bool is_community_shared
        bool is_global
        bool suspended
    }
    shared_character {
        uuid id PK
        uuid character_id
        uuid user_id FK "teacher"
        text invite_code
        int token_points_limit "percent of teacher budget"
        timestamp expired_at
        timestamp manually_stopped_at
    }
    shared_chat_conversation {
        uuid id PK "browser session ID"
        enum entity_type "character, learningScenario"
        uuid share_id "shared_character or shared_learning_scenario"
    }
```

`learning_scenario` and `shared_learning_scenario` have the same structure as `character` and `shared_character`; `learning_scenario` additionally has a task for students (`student_exercise`). `assistant` has no model and cannot be shared with students.

**Sharing scopes** of custom chats:

| Flag / table                                    | Visible to                                                |
| ----------------------------------------------- | --------------------------------------------------------- |
| none                                            | Owner only                                                |
| `is_school_shared`                              | Teachers of the owner's schools                           |
| `is_community_shared`                           | All teachers (community template)                         |
| `has_link_access`                               | Everyone with the link                                    |
| `is_global` + `*_template_mappings`             | Teachers of the mapped federal states (official template) |
| `shared_character` / `shared_learning_scenario` | Students with the invite code, until expiry               |

Suspended custom chats (`suspended`) are not accessible to anyone but the owner (see [content-suspension.md](concepts/content-suspension.md)).

## 5.3 Conversations, Files and Usage

```mermaid
erDiagram
    user_entity ||--o{ conversation : "has"
    conversation }o--o| assistant : "with"
    conversation }o--o| character : "with"
    conversation }o--o| learning_scenario : "with"
    conversation ||--o{ conversation_message : "contains"
    conversation_message }o--o{ file_table : "attaches"
    file_table ||--o{ chunk : "split into"
    conversation ||--o{ conversation_usage_tracking : "costs"

    conversation {
        uuid id PK
        uuid user_id FK
        enum type "chat, image-generation"
        timestamp deleted_at
    }
    conversation_message {
        uuid id PK
        uuid conversation_id FK
        enum role "system, user, assistant, tool"
        text content
        json tool_calls
    }
    file_table {
        text id PK "S3 key: message_attachments/id"
        text name
        text type
    }
    chunk {
        uuid id PK
        text file_id FK "null for webpages"
        text source_url "for webpages"
        vector embedding "1024 dimensions"
        text content
    }
    conversation_usage_tracking {
        uuid conversation_id
        uuid user_id
        uuid model_id "or tool_call_name"
        double costs_in_cent "fractional cents"
    }
```

- Files are attached to messages and to custom chats via mapping tables (`*_file_mapping`).
- Chunks of web pages have no file; they are identified by `source_url` and reused across chats.
- Usage of shared chats is tracked in `shared_character_chat_usage_tracking` and `shared_learning_scenario_usage_tracking` and billed to the teacher. Usage tables have no foreign keys, so the costs are kept when conversations are deleted.

## 5.4 API DB

```mermaid
erDiagram
    project ||--o{ api_key : "has"
    api_key }o--o{ llm_model : "may use"
    llm_model }o--o{ llm_provider_key : "routed via"
    api_key ||--o{ completion_usage_tracking : "billed"
    api_key ||--o{ image_generation_usage_tracking : "billed"

    project {
        text id PK
        text name
    }
    api_key {
        uuid id PK
        text project_id FK
        enum state "active, inactive, deleted"
        int limit_in_cent "monthly limit"
        timestamp expires_at
    }
    llm_model {
        uuid id PK
        text name
        text provider "default: bifrost"
        jsonb price_metadata
        jsonb settings
    }
    llm_provider_key {
        uuid id PK
        text provider
        jsonb settings "credentials"
        bool is_enabled
    }
```

- A **project** groups API keys, e.g. the chatbot of a federal state or an external application.
- The **models available to a federal state** are the models mapped to its API key (`llm_model_api_key_mapping`).
- **Provider keys** hold the credentials of the LLM providers and are synchronized to Bifrost.
