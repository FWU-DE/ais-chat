# Testing

| Test type         | Tool                         | Location                                          |
| ----------------- | ---------------------------- | ------------------------------------------------- |
| Unit tests        | Vitest                       | `*.test.ts` next to the code in all apps/packages |
| E2E and API tests | Playwright                   | `apps/*/e2e/`                                     |
| Accessibility     | axe (`@axe-core/playwright`) | Part of the e2e tests                             |
| Load tests        | k6                           | `apps/chat-bot/e2e/load_test/`                    |

How to run the tests is described in [apps/chat-bot/e2e/README.md](../../apps/chat-bot/e2e/README.md).

## Unit Tests

Run with `pnpm test`. Unit tests are part of the quality gates that must pass after every change.

## E2E Tests

- Most tests use a mock LLM (`services/mock-llm/`) that streams deterministic responses and can trigger tool calls. This keeps tests fast, stable and free of costs.
- Tests in `tests/external-services/` intentionally run against real LLMs and are run separately.
- Pull requests run only the tests tagged `@smoke` (core user journeys and cheap checks). The full regression suite runs after merging to `main`.

## Load Tests

Load tests check the performance and stability of the application under load, identify bottlenecks and measure response times. They are not run continuously, but to determine system limits and after major changes.

- **Average load test:** simulates the expected number of users.
- **Stress test:** applies more than the expected load to find the system limits and the behaviour under extreme conditions.

Smoke tests are covered by the e2e tests. Soak and spike tests are not performed.

The k6 scenarios simulate users chatting (`run-chat-test.ts`) and chatting with uploaded files (`run-file-test.ts`). They can be run locally or in Grafana Cloud k6, which provides the infrastructure needed for a large number of virtual users.

Load tests must not run against production, as they affect real users, create test data and cause LLM costs.
