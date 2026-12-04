# Error Handling

## Error Types

Services throw typed errors from `packages/shared/src/error`. All of them extend `BusinessError`, whose message is meant to be safe to log and show to the user.

| Error                  | Meaning                                            | Route handler status |
| ---------------------- | -------------------------------------------------- | -------------------- |
| `InvalidArgumentError` | Invalid input data                                 | 400                  |
| `UnauthenticatedError` | Not logged in                                      | 401                  |
| `ForbiddenError`       | No permission for the resource or action           | 403                  |
| `NotFoundError`        | Resource does not exist                            | 404                  |
| `UnexpectedError`      | Generic error returned instead of internal details | –                    |

All other errors are unexpected and result in status 500. Their details are never sent to the client.

## Handling per Context

| Context           | Handling                                                                                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server actions    | Wrap with `runServerAction` (see [AGENTS.md](../../AGENTS.md#server-actions)). Business and AI generation errors are returned to the client as a serialized result; other errors are replaced by an `UnexpectedError`.                                  |
| Route handlers    | Use `handleErrorInRoute` to map errors to HTTP status codes (see table above).                                                                                                                                                                          |
| Server components | Use `handleErrorInServerComponent`. `NotFoundError`, `ForbiddenError` and `InvalidArgumentError` result in a 404 page, so that users cannot tell whether a resource they may not access exists. Other errors are handled by the nearest error boundary. |
| API (`apps/api`)  | Requests are validated with Zod; invalid requests return 400. Missing API keys return 401, invalid API keys 403.                                                                                                                                        |

## Logging

All errors are logged (see [observability.md](observability.md)). Expected business errors, e.g. a used-up budget, can define a lower `logLevel` so they are not reported as exceptions.
