# Authentication and Authorization

The login flow is shown in the [runtime view](../06-runtime-view.md#login).

## Chatbot (`apps/chat-bot`)

### Authentication

Teachers log in via VIDIS using OpenID Connect (Auth.js, provider `vidis`). VIDIS connects the identity providers of the federal states and supports single sign-on: a user already logged in at the identity provider does not need to enter credentials again.

- `vidis_idp_hint` (e.g. `/login?vidis_idp_hint=<idp>`) skips the identity provider selection.
- **Logout:** redirects to the VIDIS logout with the ID token as hint; the VIDIS callback deletes the session cookies.
- **Backchannel logout:** when a user logs out in another application, VIDIS calls `/api/auth/backchannel-logout`. The session ID is added to a block list in Valkey, and the session is rejected on the next request.

Students do not log in. They access shared chats via invite code (see [runtime view](../06-runtime-view.md#shared-chat)).

### Profile Claims

Only the following claims of the ID token are used. All other claims (e.g. `name`, `email`) are ignored, so no personal data is stored.

| Claim                 | Optional | Meaning                                                                                                                 |
| --------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `sub`                 | no       | Unique user ID. Used as the user ID in the database.                                                                    |
| `sid`                 | no       | Session ID. Changes with every login. Used for the session block list.                                                  |
| `bundesland`          | no       | Federal state ID. Login fails if the federal state is not configured.                                                   |
| `rolle`               | no       | Role: `LEHR` (teacher), `LEIT` (school management, treated as teacher), `LERN` (student). Unknown roles become student. |
| `schulkennung`        | no       | School ID or list of school IDs.                                                                                        |
| `is_ai_chat_eligible` | yes      | Whether the user completed the mandatory training. Only checked if the federal state requires it. Default `false`.      |

`id_token` from the account is kept in the session, as it is needed for the logout at VIDIS.

### Session

The session is an encrypted JWT stored in a cookie with a lifetime of 8 hours. It contains frequently used data such as the user, the federal state and its configuration.

### Authorization

Authorization is implemented in services (`packages/shared/src/auth/authorization-service.ts`), not in routes or components:

- **Read access** to assistants, characters and learning scenarios is granted to the owner and, unless the item is suspended, if it is shared via link, with the community, with the owner's school, or as an official template for the user's federal state.
- **Write access** is granted to the owner only.
- **Role:** creating shared chats requires the teacher role.
- **Product access:** checked per request. Students are blocked unless enabled for the federal state, and teachers without training are blocked if the federal state requires it.
- **Permissions:** special permissions, such as creating official templates, are stored per user in `user_permissions` and managed in the admin app.

Following the naming conventions, `allowedTo*` functions return a boolean, and `verify*` functions throw a `ForbiddenError`.

## Admin (`apps/admin`)

Administrators log in via Keycloak using OpenID Connect (Auth.js, provider `keycloak`), not via VIDIS. The role is read from the token claims:

| Role     | Access                                                                    |
| -------- | ------------------------------------------------------------------------- |
| `Admin`  | Full access.                                                              |
| `Editor` | Restricted to the editor area, e.g. the configuration of the chatbot app. |

Users without one of these roles cannot access the admin app. The session is stored as a cookie and deleted on logout.
