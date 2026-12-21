# 9. Glossary

Domain terms used in code, specs and documentation. Code and docs are in English; the UI is in German. Use these terms consistently in specs and code.

## Users and Tenants

| Term           | UI (German)               | Code                          | Description                                                                                               |
| -------------- | ------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| Teacher        | Lehrkraft (LK)            | `userRole: 'teacher'`         | Logged-in user. Creates custom chats and shares them with students. VIDIS roles `LEHR` and `LEIT`.        |
| Student        | Schülerin / Schüler (SuS) | `userRole: 'student'`         | Uses shared chats via invite code without logging in. VIDIS role `LERN`.                                  |
| Administrator  | –                         | `AdminRole`                   | User of the admin app with the role `Admin` or `Editor`.                                                  |
| Federal state  | Bundesland                | `federalState`                | Tenant. Configures budgets, feature toggles, design, chat retention and the API key (thereby the models). |
| Feature toggle | –                         | `federalState.featureToggles` | Per-federal-state switch for a feature, e.g. `isImageGenerationEnabled`, `isStudentAccessEnabled`.        |
| School         | Schule                    | `schoolIds`                   | Schools of a user, provided by VIDIS. Used for sharing within a school.                                   |

## Chats

| Term              | UI (German)          | Code                                        | Description                                                                                                    |
| ----------------- | -------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Conversation      | Chat                 | `conversation`                              | Chat of a logged-in user with an LLM, optionally with a custom chat. Type `chat` or `image-generation`.        |
| Message           | Nachricht            | `conversationMessage`                       | Message in a conversation with role `user`, `assistant`, `tool` or `system`.                                   |
| General chat      | Chat                 | –                                           | Conversation of type `chat` without a custom chat.                                                             |
| Custom chat       | –                    | –                                           | Umbrella term for assistants, characters and learning scenarios.                                               |
| Assistant         | Assistent            | `assistant`                                 | Custom chat with instructions for a teacher's recurring tasks. Similar to Custom GPTs.                         |
| Character         | Dialogpartner        | `character`                                 | Custom chat in which the LLM acts as a person or thing, e.g. a historical figure. Can be shared with students. |
| Learning scenario | Lernszenario         | `learningScenario`                          | Custom chat with a task for students (`studentExercise`). Can be shared with students.                         |
| Help assistant    | Hilfe-Chat           | `HELP_MODE_ASSISTANT_ID`                    | Built-in assistant that answers questions about the application.                                               |
| Shared chat       | –                    | `sharedCharacter`, `sharedLearningScenario` | A character or learning scenario shared with students via invite code, with a time limit and budget cap.       |
| AI-simulated      | KI-simuliert         | `isAiSimulated`                             | Marks custom chats in the `historical-figures` category: AI badge on the avatar, text in the chat header.      |
| Invite code       | Code                 | `inviteCode`                                | Code with which students open a shared chat.                                                                   |
| Agent loop        | –                    | `runAgentLoop`                              | Repeated LLM calls in which the LLM can call tools before giving its final answer.                             |
| Tool              | –                    | `apps/chat-bot/src/app/api/chat/tools/`     | Function the LLM can call, e.g. web search, web scraper, file retrieval, calculator.                           |
| Personal context  | Persönlicher Kontext | `personalContext`                           | Free text of a teacher about themselves and their preferences, used in the general chat when enabled.          |

## Sharing and Templates

| Term               | UI (German) | Code                             | Description                                                                     |
| ------------------ | ----------- | -------------------------------- | ------------------------------------------------------------------------------- |
| School sharing     | –           | `isSchoolShared`                 | Custom chat visible to teachers of the owner's schools.                         |
| Community template | Community   | `isCommunityShared`              | Custom chat shared with all teachers after review (`communityTemplateRequest`). |
| Official template  | Vorlage     | `isGlobal`, `*TemplateMapping`   | Custom chat provided by admins or permitted users for selected federal states.  |
| Link access        | Link        | `hasLinkAccess`                  | Custom chat accessible to everyone with the link.                               |
| Suspension         | Sperrung    | `suspended`, `suspensionRequest` | Shared content blocked by an admin after a report.                              |

## Models and Budget

| Term              | UI (German)  | Code                                     | Description                                                                                                                |
| ----------------- | ------------ | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| LLM / model       | Modell       | `llmModel`                               | Language, image, speech or embedding model, configured in the API DB.                                                      |
| Static model role | –            | `StaticModelRole`                        | Model used for a system task, e.g. `default-chat`, `fallback`, `auxiliary` (titles), `safety`.                             |
| API key           | –            | `apiKey`                                 | Key of the API DB. Defines the available models and a monthly limit. Each federal state has one.                           |
| Project           | –            | `project`                                | Group of API keys in the API DB, e.g. per client application.                                                              |
| Provider key      | –            | `llmProviderKey`                         | Credentials of an LLM provider, synchronized to Bifrost.                                                                   |
| Budget            | –            | `teacherPriceLimit`, `studentPriceLimit` | Monthly cost limit per user in cents, configured per federal state.                                                        |
| Token volume      | Tokenvolumen | `tokenPoints*`                           | The budget as shown to users, in percent of the monthly budget. Also the budget cap of a shared chat (`tokenPointsLimit`). |
| Voucher           | Gutschein    | `voucher`                                | Code that increases a user's budget for a number of months.                                                                |
| Usage tracking    | –            | `*UsageTracking`                         | Costs per model call or tool call, stored for budgets and reporting.                                                       |

## AI Terms

| Term                                 | Description                                                                             |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| RAG (Retrieval-Augmented Generation) | Retrieving relevant chunks of attached files and web pages and passing them to the LLM. |
| Chunk                                | Section of a file or web page, stored with its embedding (`chunk` table).               |
| Embedding                            | Vector representation of a text, used for similarity search (pgvector).                 |
| Safety check                         | Check of the user input with a safety model before it is sent to the LLM.               |
