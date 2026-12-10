# 2. Constraints

## Technical Constraints

| Constraint | Explanation                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Next.js    | The web applications (`apps/chat-bot`, `apps/admin`) are built with Next.js.                                                   |
| PostgreSQL | Relational data and embeddings are stored in PostgreSQL; uploaded files and generated images use S3-compatible object storage. |
| Kubernetes | The system is operated on Kubernetes. The applications are therefore delivered as container images.                            |
| VIDIS      | VIDIS must be used as the authentication provider.                                                                             |

## Organizational Constraints

| Constraint | Explanation                                                                                                                                                                                                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GDPR       | Data must only be processed within the EU. Chatbot user records use pseudonymous VIDIS profile fields rather than names or email addresses, but the complete ID token is retained in the encrypted session for logout. Admin authentication and Sentry auditing also process administrator names and email addresses. |
