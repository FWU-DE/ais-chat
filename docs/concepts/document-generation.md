# Document Generation

The `generate_document` tool lets the assistant offer DOCX, PDF, HTML and PPTX documents, for example
worksheets, summaries or teaching material. The document appears below the assistant answer with download button.
Why it is built this way and which alternatives were rejected is in [the ADR](../adrs/adr-011-document-generation.md).

## Flow

```text
User request
→ top-level LLM calls generate_document with generated content
→ tool call holds format, title and content
→ AI Activity stores the document data
→ client shows the document attachment
→ on click: client builds DOCX, HTML or PPTX itself; for PDF it sends the tool call ID plus images
  and plots to the server
→ download
```

The diagram shows what happens on click per format. DOCX, HTML and PPTX are built in the client
(browser); only PDF is rendered on the server.

```mermaid
flowchart LR
    subgraph client["Client (browser)"]
        start["Download click"]
        generated["document-generation/index.ts<br/>createGeneratedDocumentBlob"]
        docx["docx-builder.ts<br/>via remark-docx"]
        html["html-builder.ts"]
        pptx["pptx-builder.ts<br/>via PptxGenJs"]
        pdf["pdf-builder.ts"]
        blob["Blob"]
        download["Download"]
        start --> generated
        generated -->|DOCX| docx
        generated -->|HTML| html
        generated -->|PPTX| pptx
        generated -->|PDF| pdf
        docx --> blob
        html --> blob
        pptx --> blob
        blob --> download
    end

    subgraph server["Server"]
        api["/api/generate-document/pdf"]
        sharedApi["/api/v1/shared-chat"]
        render["pdf-renderer.ts"]
        gotenberg["Gotenberg"]
        api <--> render
        sharedApi <--> render
        render <--> gotenberg
    end

    pdf -->|"authenticated: conversationId, toolCallId, images, plots"| api
    pdf -->|"shared chat: session, toolCallId, images, plots"| sharedApi
    api --> blob
    sharedApi --> blob
```

The sequence diagram shows the whole life of a document, from the request to the download.

```mermaid
sequenceDiagram
    actor User
    box rgba(128, 128, 128, 0.15) Frontend
        participant Client as Client (browser)
    end
    box rgba(128, 128, 128, 0.15) Backend
        participant Chat as Chat route
        participant Pdf as PDF endpoints<br/>/api/generate-document/pdf (regular chat)<br/>/api/v1/shared-chat/generate-document/pdf (shared chat)
        participant DB
        participant Gotenberg
    end
    participant LLM

    rect rgba(59, 130, 246, 0.15)
        Note over User,LLM: 1. Generation: the LLM writes the content
        User->>Client: Asks for a document
        Client->>Chat: Chat request
        Chat->>LLM: Messages and tools
        LLM-->>Chat: generate_document call with format, title, content
        Chat->>Chat: Validate arguments
        Chat-->>Client: Tool result (status, fileName, format) and AI Activity step
        Chat->>DB: Save conversation with tool call
        Chat-->>Client: Stream finished
        Client->>User: Show document attachment with download button
    end

    rect rgba(34, 197, 94, 0.15)
        Note over User,Gotenberg: 2. Download on click
        User->>Client: Click download
        alt DOCX, HTML or PPTX: built in the browser
            Client->>Client: Build document from the content of the step
        else PDF: rendered on the server
            rect rgba(249, 115, 22, 0.2)
                Client->>Pdf: toolCallId, { conversation - regular chat / session - shared chat } , images, plots
                Pdf->>DB: Load tool call
                DB-->>Pdf: Markdown and title
                Pdf->>Gotenberg: Sanitized HTML
                Gotenberg-->>Pdf: PDF
                Pdf-->>Client: PDF response
            end
        end
        Client->>User: Download
    end
```

- The LLM writes the content. The handler only validates the arguments with Zod and returns metadata (`{ status: 'created', fileName, format }`).
- The content lives in the tool call and the AI Activity step because the client needs it later. The
  tool result holds only `status`, `fileName` and `format`, so the content is not stored twice.
- Generated documents are not stored in S3. After a reload the document is built again.

## Client generation

- `createGeneratedDocumentBlob` in `document-generation/index.ts` is the entry point for the download and passes
  the content to the correct format renderer.
- The download button appears only after the message stream has finished (the conversation is saved
  at the end of the stream and both PDF routes read it from the database).

All four formats embed generated images through the same file references as uploads. The client
uses the file's metadata to add the AI marker when a renderer loads a generated image.
See [Chat image generation](chat-image-generation.md).

## Prompt

- Format-specific guidance is part of the tool description (`buildGenerateDocumentGuidelines`), not
  the system prompt.
- The system prompt keeps two rules in
  `apps/chat-bot/src/app/api/utils/system-prompt.ts`: ask for the format if it was not named before
  generating content and the behaviour after creating the document.
- `NO_HORIZONTAL_RULES_IN_PDF` stands at the start of the tool description because otherwise the models
  follow the general format rule. In PPTX `---` is a wanted slide break, so the ban is PDF only.

## DOCX

```text
unified → remark-parse → remark-math-extended → remark-gfm → remark-docx
  plugins: plot, paddedCodeBlock (Shiki), styledBlocks, highlightedBlock
```

- `docx-builder.ts` is also used by the conversation export (`formatConversationExport`), that way
  styling stays the same for both.
- Markdown blocks are prepared separately, then the combined tree is compiled once. The DOCX
  transformer and compiler share file data because `remark-docx` stores the binary there.
- `remark-docx` and the builder must resolve the same `docx` copy, because the custom renderers use
  `instanceof` checks. Two copies silently drop content; the DOCX tests catch it.
- Images go through `loadDocumentImage` (at most 240 px, converted to PNG if needed). Unresolved
  image targets are fetched directly, including external URLs.

## HTML

- `html-builder.ts` (`htmlToBlob`) outputs the full HTML document from the LLM as a blob.
  The content is always finished HTML, never Markdown.
- `<img src="attachment://...">` is loaded during the download and replaced by embedded Base64 data so
  images stay visible when the saved document is opened.

## PDF

```text
Click → client (pdf-builder.ts) → POST /api/generate-document/pdf (signed in) or /api/v1/shared-chat/generate-document/pdf
→ route loads Markdown and title from the stored tool call
→ pdf-renderer.ts (Markdown → sanitized HTML) → Gotenberg (Chromium) → PDF blob → download
```

**Client (`pdf-builder.ts`)**

- The Markdown is parsed once with `remark-parse`; image targets and plot blocks are read from the tree
  and images are loaded and sent as Base64.
- The client never sends Markdown or title, only the `toolCallId` of the document (the activity step
  ID) plus `images` and `plots`. Signed in it adds the `conversationId`; in a shared chat it adds
  invite code, entity and session (`DocumentSource` in `document-generation/index.ts`).

**Server (`route.ts`, `pdf-renderer.ts`, `generate-document-tool-call-helper.ts`)**

- Both routes call `getGeneratedDocument` with the loaded tool calls. It picks the
  `generate_document` call with the `toolCallId`, requires format `pdf` and returns title and
  content; the route renders it and builds the response. `pdfAssetsSchema` validates `images` and
  `plots`.
- Markdown is turned into HTML with remark/rehype. Two own plugins (`resolveImageReferences`,
  `embedPlots`) swap in the data URLs and plot images sent by the client; unknown images are dropped.
- `rehype-sanitize` allows only `data:` for `src`, so external image URLs never reach the PDF.
- The HTML goes to Gotenberg (`/forms/chromium/convert/html`) with options set in `pdf-renderer.ts`.

**Document lookup**

- Neither route accepts Markdown. Signed in, `dbGetConversationToolCalls` reads the call from the
  user's own conversation (`conversationId` and `userId`).
- In a shared chat the route first checks that the shared chat is neither deleted nor suspended and
  that the session belongs to invite code and entity. Then `dbGetSharedChatConversationToolCalls`
  reads the call. Expiry and manual stopping are not checked on purpose: documents of an expired
  or stopped shared chat can still be downloaded.
- An unknown shared chat answers 404 (`getSharedChatEntity`); a deleted or suspended one, a foreign
  session or a missing call answers 403.
- Only the one assistant message with the call is loaded (JSON containment on `tool_calls`, cast to
  `jsonb` because the column is `json`), not the whole conversation.
- Calls that were never executed are accepted too: the content is still the model's own output from
  this conversation.
- Images and plots in the body are not checked against the conversation. They are limited in size and
  number and pass the sanitizer only as data URLs.

**Operation**

- Gotenberg runs as its own container (`gotenberg/gotenberg:9.5.1-chromium`, port 8002). The URL comes
  from `GOTENBERG_URL`.
- Gotenberg has no authentication of its own and must only be reachable inside the internal network.
- Start options disable JavaScript and all network access
  (`--chromium-disable-javascript=true`, `--chromium-deny-private-ips=true`,
  `--chromium-deny-public-ips=true`); local documents except `/tmp` are blocked by default.

## PPTX

```text
Click → pptx-builder.ts
→ remark-parse → remark-math-extended → remark-gfm (MDAST)
→ split into slides → blocks become units with estimated height → paginate → PptxGenJS
→ only with formulas: open ZIP (JSZip), replace markers with OMML → PPTX blob
```

The presentation is built in the browser like DOCX. Code is in `apps/chat-bot/src/utils/document-generation/pptx/` and `packages/shared/src/document-generation/pptx/`.

**Slide structure**

- Every `#` and `##` heading and every `---` starts a slide; the heading becomes the slide title.
- A first `#` heading with at most one plain text paragraph becomes a title slide, a heading without
  content a section slide.
- Titles are placeholders of the slide master, so outline view and screen readers see them as titles.

**Layout and pagination**

- PptxGenJS has no text flow, so each block gets an estimated height. `paginate()` stacks the blocks
  and starts a continuation slide with the same title when the next one does not fit. Long tables
  repeat the header row.
- A single oversized block (for example a long code block) stays on the slide with `fit: 'shrink'`.

**Design**

- Colors and fonts are theme references, so a different design in PowerPoint restyles the whole deck.
  They resolve against the default theme PptxGenJS writes (Office color scheme, Calibri).

**Formulas**

- PptxGenJS writes no Office math (OMML). Each formula becomes a marker run (`@@MATH<n>@@`) that is
  replaced in the slide XML after `pptx.write()` (`pptx-math.ts`). Without formulas the document is not
  reopened as ZIP.
- The conversion chain is the same as in the DOCX export: LaTeX → MathML (KaTeX) → OMML
  (`mathml2omml`). If a formula cannot be converted it stays as LaTeX text.
- `pptx-math.ts` corrects output of `mathml2omml` that PowerPoint rejects or renders wrongly (for
  example the Word-only `<w:rPr/>` and unescaped `<` and `&`, which make PowerPoint report the document as
  damaged). The comments there explain each correction.
