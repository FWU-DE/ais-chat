# 2. Constraints

## Technical Constraints

| Constraint | Explanation                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------- |
| Next.js    | The web applications (`apps/chat-bot`, `apps/admin`) are built with Next.js.                        |
| PostgreSQL | Relational data and embeddings are stored in PostgreSQL; uploaded files and generated images use S3-compatible object storage. |
| Kubernetes | The system is operated on Kubernetes. The applications are therefore delivered as container images. |
| VIDIS      | VIDIS must be used as the authentication provider.                                                  |

## Organizational Constraints

| Constraint | Explanation                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GDPR       | Data must only be processed within the EU. AIS.chat does not process personal data such as first name, last name or email address; it only uses the pseudonymous user ID, role, school IDs and federal state provided by VIDIS. |
