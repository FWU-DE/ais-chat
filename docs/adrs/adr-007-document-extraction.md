# ADR-007: Document Extraction Service

- **Date:** 2026-06-30
- **Status:** Accepted

## Context

Uploaded documents were processed in the Next.js process (PDF via `unpdf`, DOCX via `mammoth`). Only raw text was extracted, embedded images were lost, and processing large files put load on the app container.

A separate service should convert files to Markdown, extract embedded images, be easy to integrate and use few resources. Three open-source solutions were compared:

| Solution     | Advantages                                                             | Disadvantages                                                                |
| ------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Kreuzberg    | Small image, low latency and memory usage, native Markdown output, OCR | Tables extracted as plain text; vector graphics in PDFs may be lost          |
| Docling      | Best layout, table and image extraction                                | Large image (2–4 GB), high memory usage, slower, downloads models at runtime |
| Unstructured | Very broad format support, good image extraction                       | Very large image (5+ GB), slow, no Markdown output                           |

## Decision

Kreuzberg is used as a containerized extraction service. The better layout fidelity of Docling does not justify its higher resource usage for this use case.

## Consequences

- The chatbot sends uploaded files to the extraction service (`XBERG_URL`) and receives Markdown.
- The service must be operated together with the chatbot.
