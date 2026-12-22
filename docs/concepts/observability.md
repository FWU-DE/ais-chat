# Observability

The goal is to monitor the state and behaviour of the applications, detect problems early and optimize performance. Monitoring of the infrastructure (databases, cluster, network) is part of the deployment and not documented here.

| Signal  | Technology                        | Destination                    |
| ------- | --------------------------------- | ------------------------------ |
| Errors  | Sentry                            | Sentry                         |
| Logs    | Sentry (Next.js apps), pino (API) | Sentry, stdout (API as JSON)   |
| Traces  | Sentry (OpenTelemetry-based)      | Sentry                         |
| Metrics | OpenTelemetry                     | OTLP endpoint, e.g. Prometheus |

## Logging

Never use `console.*` in application code.

- **Next.js apps:** use `logDebug`, `logInfo`, `logWarning` and `logError` from `packages/shared/src/logging`. Messages are sent to Sentry; the minimum level is set with `NEXT_PUBLIC_SENTRY_LOG_LEVEL`. Errors are always sent. With `LOG_TO_STDOUT=true` (or in development), logs are also written to stdout.
- **API:** use the pino logger from `apps/api/src/logger.ts`. Logs are written as JSON to stdout; errors are also sent to Sentry.

## Sentry

Sentry is integrated in all apps, on the server and in the browser. Sample rates are configured via `SENTRY_*` environment variables.

Data protection: cookies and prompt or message content in request bodies are removed before sending (`packages/shared-core/src/sentry/scrub.ts`), and inputs and outputs of AI calls are not recorded. No user is set in the chatbot. The admin app sets the admin user for audit purposes.

## Metrics

Metrics are exported via OTLP to `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`. Each service is identified by `service.name` (`ais-chat-app`, `ais-chat-admin`, `ais-chat-api`).

| Metric                                                                           | Description                                                                           |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `process_memory_usage`                                                           | Node.js memory usage.                                                                 |
| `tool_call_duration`                                                             | Duration of AI tool calls per tool and status.                                        |
| `estimated_token_usage`                                                          | Generations billed with estimated instead of reported tokens.                         |
| `ai_generation_rss_delta`, `image_processing_rss_delta`                          | Memory growth during AI generation and image processing.                              |
| `crawl4ai_success_total`, `readability_success_total`, `webscraper_failed_total` | Success and failure of web scraping.                                                  |
| `personal_context_generation_total`                                              | Personal context generations that called the model, by `status` (`success`, `error`). |

Metric attributes must not contain user identifiers, prompts or completions.

Counts that can be read from the databases, such as teachers with an active personal context per federal state, are not exported as metrics; dashboards query the database (see [personal-context.md](personal-context.md)).

For local development, `devops/docker/monitoring.yml` starts Prometheus (with OTLP receiver) and Grafana.

## Usage Statistics

Usage statistics such as consumed budget per federal state or usage of models and characters are derived from the usage tracking tables in the databases, not from metrics. Statistics must be anonymous: they describe how the system is used, not what a specific user did. There is no tracking of user behaviour in the browser.
