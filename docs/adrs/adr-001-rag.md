# ADR-001: Retrieval-Augmented Generation (RAG)

- **Date:** 2025-05-13
- **Status:** Accepted

## Context

Users switch between models but expect similar behaviour from all of them. In particular, every model should be able to handle large documents. The expected load is hard to estimate. There is no requirement to offer RAG to other API consumers.

## Decision

- RAG is implemented in TypeScript in the chatbot (`apps/chat-bot`), not in the API. The API has no relation between chats, users and data, so managing the documents there would add considerable complexity. TypeScript offers sufficient performance and libraries for pre- and post-processing.
- Embeddings are stored in the existing PostgreSQL database using the pgvector extension.
- A pay-per-use embedding model (`BAAI/bge-m3`) is used.

## Consequences

- No additional vector database is required.
- RAG is only available in the chatbot, not via the public API.

The current retrieval flow is described in the [runtime view](../06-runtime-view.md#rag-ingestion).
