# Concept Docs Index

Topic-specific concept and best-practice docs. Check this table for a relevant doc before
implementing related features; open the linked doc for full details.

<!-- prettier-ignore -->
| Doc | Use when |
|-----|----------|
| [tool-calls.md](tool-calls.md) | Adding or modifying chat tools in `apps/chat-bot/src/app/api/chat/tools/` (tool registration, AI Activity integration) |
| [ai-activity.md](ai-activity.md) | Changing how tool calls and reasoning are shown to users (step building, streaming, reload, rendering) |
| [ui-layout.md](ui-layout.md) | Building or changing responsive UI layouts (Tailwind breakpoints, mobile-first design, element reordering across breakpoints) |
| [api-design.md](api-design.md) | Adding or modifying API routes |
| [popularity.md](popularity.md) | Changing how assistants, characters and learning scenarios are ranked by popularity |
| [local-env.md](local-env.md) | Adding or changing env vars, or touching dev scripts and env loading |
| [external-data-validation.md](external-data-validation.md) | Handling data from outside the system (API requests, third-party/LLM provider responses, webhooks, `JSON.parse`) |
| [text-to-speech.md](text-to-speech.md) | Changing speech generation, streaming, text splitting or preprocessing for read-aloud |
| [docker-publishing.md](docker-publishing.md) | Changing `.github/workflows/docker.yml` or the conditions under which images are pushed to GHCR |
| [code-block-download.md](code-block-download.md) | Changing how code blocks are downloaded as files (file name resolution, extension lookup, name sanitizing) |
| [container-images.md](container-images.md) | Changing a Dockerfile base image or runtime stage |
| [mermaid-diagrams.md](mermaid-diagrams.md) | Adding or editing diagrams in `docs/` (Mermaid syntax, GitHub and VS Code preview) |
| [file-generation.md](file-generation.md) | Changing `generate_document` or the DOCX, PDF, HTML and PPTX renderers (flow, prompt, shared-chat PDF route, Gotenberg, PPTX layout and formulas); decisions and alternatives are in [adrs/adr-file-generation.md](../adrs/adr-file-generation.md) |
