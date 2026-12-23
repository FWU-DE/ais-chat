# 7. Concepts

Topic-specific concept and best-practice docs. Check this table for a relevant doc before
implementing related features; open the linked doc for full details. Add a new doc when a
pattern applies to more than one feature.

## Architecture and Code

<!-- prettier-ignore -->
| Doc | Use when |
|-----|----------|
| [authentication-and-authorization.md](authentication-and-authorization.md) | Changing login, logout, session handling, VIDIS profile claims, access checks or admin roles |
| [error-handling.md](error-handling.md) | Throwing or handling errors in services, server actions, route handlers or server components |
| [api-design.md](api-design.md) | Adding or modifying API routes |
| [external-data-validation.md](external-data-validation.md) | Handling data from outside the system (API requests, third-party/LLM provider responses, webhooks, `JSON.parse`) |
| [observability.md](observability.md) | Adding logs, metrics or Sentry instrumentation, or changing what telemetry data is sent |
| [local-env.md](local-env.md) | Adding or changing env vars, or touching dev scripts and env loading |

## Features

<!-- prettier-ignore -->
| Doc | Use when |
|-----|----------|
| [tool-calls.md](tool-calls.md) | Adding or modifying chat tools in `apps/chat-bot/src/app/api/chat/tools/` (tool registration, AI Activity integration) |
| [ai-activity.md](ai-activity.md) | Changing how tool calls and reasoning are shown to users (step building, streaming, reload, rendering) |
| [web-scraping.md](web-scraping.md) | Changing how web pages are scraped (Crawl4AI, Readability fallback, content filtering) |
| [text-to-speech.md](text-to-speech.md) | Changing speech generation, streaming, text splitting or preprocessing for read-aloud |
| [popularity.md](popularity.md) | Changing how assistants, characters and learning scenarios are ranked by popularity |
| [content-suspension.md](content-suspension.md) | Changing how users report shared content or how admins suspend it |
| [code-block-download.md](code-block-download.md) | Changing how code blocks are downloaded as files (file name resolution, extension lookup, name sanitizing) |
| [personal-context.md](personal-context.md) | Changing the personal context in the settings, its use in the general chat or its generation from recent chats |

## UI

<!-- prettier-ignore -->
| Doc | Use when |
|-----|----------|
| [ui-layout.md](ui-layout.md) | Building or changing UI (UI goals, themes, Tailwind breakpoints, mobile-first design, element reordering across breakpoints) |

## Development Process

<!-- prettier-ignore -->
| Doc | Use when |
|-----|----------|
| [testing.md](testing.md) | Writing unit, e2e or load tests, or deciding which test type to use |
| [git-workflow.md](git-workflow.md) | Creating pull requests, reviewing code or changing CI workflows |
| [dependency-updates.md](dependency-updates.md) | Updating dependencies, reviewing Dependabot PRs or fixing vulnerable transitive dependencies |
| [container-images.md](container-images.md) | Changing a Dockerfile base image or runtime stage |
| [docker-publishing.md](docker-publishing.md) | Changing `.github/workflows/docker.yml` or the conditions under which images are pushed to GHCR |
| [mermaid-diagrams.md](mermaid-diagrams.md) | Adding or editing diagrams in `docs/` (Mermaid syntax, GitHub and VS Code preview) |
| [chat-image-generation.md](chat-image-generation.md) | Changing the `generate_image` tool, generated images in the chat answer, copy, read-aloud, downloads or the AI marker |
| [document-generation.md](document-generation.md) | Changing `generate_document` or the DOCX, PDF, HTML and PPTX renderers (flow, prompt, shared-chat PDF route, Gotenberg, PPTX layout and formulas); decisions and alternatives are in [adrs/adr-011-document-generation.md](../adrs/adr-011-document-generation.md) |
