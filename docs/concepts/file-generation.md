# File Generation

The `generate_document` tool lets the assistant offer DOCX, PDF, HTML and PPTX files, for example
worksheets, summaries or teaching material. The file appears below the assistant answer with file
name, format and a download button. Why it is built this way and which alternatives were rejected is
in [the ADR](../adrs/adr-file-generation.md). For adding tools in general see
[tool-calls.md](tool-calls.md), for how the step is shown see [ai-activity.md](ai-activity.md).

## Flow

```text
User request
→ top-level LLM calls generate_document
→ tool call holds format, title and content
→ AI Activity stores the document data
→ client shows the file attachment
→ on click: client builds DOCX, HTML or PPTX itself; for PDF it sends Markdown, images and plots
  to the server
→ download
```

- The LLM writes the content (it knows the conversation, audience, language and uploaded files). The
  handler only validates the arguments with Zod and returns metadata; it never renders.
- The content lives in the tool call and the AI Activity step because the client needs it later. The
  tool result holds only `status`, `fileName` and `format`, so the content is not stored twice.
- Generated files are not stored in S3. After a reload the file is built again.

## Tool and AI Activity

- `generate_document` is a normal `ToolRegistration` in
  `apps/chat-bot/src/app/api/chat/tools/generate-document-tool.ts` (definition, handler, activity).
  Parameters are built with `toolParameters()` from `@ais-chat/ai-core` (strict-mode safe: every
  property must be required).
- Zod schema: `format` from `GENERATED_DOCUMENT_FORMATS` (`docx`, `pdf`, `html`, `pptx`), `title`
  trimmed with 1–80 characters, `content` trimmed with 1–100,000 characters. For `html` the content
  must start with `<!doctype html>` and contain a complete `<html>…</html>` document.
- The handler returns `{ status: 'created', fileName, format }` or
  `{ error: 'Invalid arguments (...)' }`.
- `createStep` runs before the tool result and stores `document: { fileName, title, format, content }`
  in the step. `title` is optional so older stored steps still parse; PDF uses it as the document
  title. Invalid arguments produce a step without a document.
- File names are sanitized identically on server and client in `generated-document-format.ts`;
  unusable titles fall back to `Dokument`. That file must stay importable without browser APIs so
  server code (tool, types) does not load the DOCX stack.

## Client generation

- `createGeneratedDocumentBlob` in `generated-document.ts` (client only) imports the renderers for
  DOCX, HTML, PDF and PPTX statically. Options such as title and shared-chat context are passed as an
  object.
- `generated-document-attachment.tsx` shows the attachment, builds the image references and reports
  errors with a toast (`files.toasts.download-error`).
- The download button appears only after the message stream has finished (the conversation is saved
  at the end of the stream in `persistResponse`, before `done()`, and the shared-chat PDF route reads
  it from the database).
- Plot rendering and collecting referenced images live in `document-markdown.ts` and are shared by
  PDF and PPTX. `getValidPlotSpec` (`plot-spec.ts`) is shared by DOCX and `document-markdown.ts`
  (PDF, PPTX); `parsePlotSpec` stays for callers that need the error message.

## Prompt

- Format-specific guidance (`generate-document-description.ts`, split per format: overview,
  DOCX/PDF, PPTX, HTML, images) is part of the tool description, not the system prompt.
- `constructToolGuidelines` in `apps/chat-bot/src/app/api/utils/system-prompt.ts` keeps two rules
  whenever the tool is active: ask for the format if it was not named (`DOCUMENT_FORMAT_RULE`, models
  guess otherwise) and the behaviour after creating the file (`DOCUMENT_RESULT_RULE`: no download
  link, HTML warning, error case). They are in the system prompt because the last agent iteration
  runs without tool definitions (`packages/ai-core/src/chat/agent-loop.ts`).
- `NO_HORIZONTAL_RULES_IN_PDF` stands at the start of the tool description and of the `content`
  parameter. In PPTX `---` is a wanted slide break, so the ban is PDF only.
- The `create_plot` hint is part of the tool description even if the plot tool is disabled for an
  organization.
- The HTML malware warning is a request to the model, not a technical safeguard.

## Image references

- Uploaded images are announced to the LLM as
  `<attachment ref="attachment://<fileId>">Name</attachment>` (`annotateMessageAttachmentNames`); the
  `fileId` is encoded with `encodeURIComponent`. The model uses the reference instead of the file name.
- The client resolves `attachment://` through the chat's file mapping into image URLs. In shared
  chats `getSharedChatImageUrl({ forExport: true })` is used.
- Image syntax depends on the format: Markdown targets (`![alt](attachment://...)`) for DOCX, PDF and
  PPTX, `<img src="attachment://..." alt="...">` for HTML.
- In the conversation export image URLs are encoded as Markdown targets (`encodeURI`, parentheses as
  `%28`/`%29`) so file names cannot break the Markdown.

## DOCX

```text
unified → remark-parse → remark-math-extended → remark-gfm → remark-docx
  plugins: html, latex, image, plot, paddedCodeBlock (Shiki), styledBlocks, symbolFont
```

- `markdown-docx.ts` is also used by the conversation export (`formatConversationExport`).
- Code blocks are highlighted with Shiki and rendered as a padded table cell; tables and rules have
  their own styles.
- `jsxgraph-json` blocks are detected before rendering. Their plots are activated temporarily with
  `activateLivePlots` and released after the export. `renderPlotImage` prefers the visible SVG and
  otherwise renders a temporary offscreen board. On failure the block stays as code and a warning is
  logged.
- Images go through `loadDocumentImage` (at most 240 px, converted to PNG if needed). Unresolved
  image targets are fetched directly, including external URLs.
- Default font is Barlow. A plain `font` string in `docx` only sets `ascii`/`hAnsi`; for characters
  without a Barlow glyph (checkboxes, arrows) `symbolFontPlugin` sets a symbol font. Word still does
  not always pick fallbacks consistently.

## HTML

- `html-document.ts` (`htmlToBlob`) outputs the full HTML document from the LLM as a blob without an
  iframe wrapper. The content is always finished HTML, never Markdown.
- `<img src="attachment://...">` is loaded during the download and replaced by embedded Base64 data so
  images stay visible when the saved file is opened over `file://`. Nothing else, including inline
  JavaScript, is rewritten. Large images must be converted to Base64 in chunks, not with
  `String.fromCharCode(...bytes)` (`RangeError`).
- The title comes from the generated HTML; the file name still comes from the `title` argument.
- Interactive HTML runs JavaScript when opened locally and is therefore not fully trustworthy.
- `sandbox="allow-scripts"` without `allow-same-origin` blocks `localStorage` and `sessionStorage`
  (`DOMException`); a small in-memory replacement inserted before the document's own code fixes that
  without loosening the sandbox (data survives only until the file is closed).

## PDF

```text
Click → client (markdown-pdf.ts) → POST /api/generate-document/pdf (signed in)
                                  or /api/v1/shared-chat/generate-document/pdf
→ pdf-service.ts (Markdown → sanitized HTML) → Gotenberg (Chromium) → PDF blob → download
```

**Client (`markdown-pdf.ts`)**

- The Markdown is parsed once with `remark-parse`; referenced image targets (`image` and
  `definition`, so reference images too) and `jsxgraph-json` blocks are read from the tree.
- Only images that occur in the Markdown are loaded (`loadDocumentImage`, at most 240 px) and sent as
  Base64. Otherwise one unused, unloadable image or more than 20 uploads would break the PDF.
- Plots can only be drawn in the browser. `renderPlots` renders each valid, distinct spec (at most 10) to PNG and sends it keyed by the block code.
- Signed in, the client sends `markdown`, `title`, `images` and `plots`. In a shared chat it sends to
  `/api/v1/shared-chat/generate-document/pdf` only invite code, entity, session and the `toolCallId`
  of the document (the activity step ID) plus `images` and `plots`, but neither Markdown nor title.

**Server (`pdf-service.ts`, `route.ts`, `pdf-response.ts`)**

- The route requires a signed-in user (`getUser`) and validates the body with `pdfRequestSchema`:
  Markdown up to 100,000 characters, title up to `MAX_FILE_NAME_LENGTH` (80), at most 20 images
  (PNG/JPEG, Base64 up to 2 MB) and 10 plots.
- Pipeline: `remark-parse`, `remark-gfm`, `remark-math-extended`, then two own plugins.
  `resolveImageReferences` replaces `attachment://` with the sent data URLs (also for reference
  images) and drops unknown images; `embedPlots` replaces plot code blocks with the image sent for the
  same code. Then `remark-rehype`, `rehype-sanitize`, `rehype-katex` (MathML), `rehype-document`
  (document skeleton with `lang="de"`, `<title>` and the styles from `pdf-styles.ts`, no viewport
  meta) and `rehype-stringify`.
- `rehype-sanitize` runs before `rehype-katex`. Its schema allows only `data:` for `src` and the
  formula classes of `remark-math-extended`, so external image URLs never reach the PDF.
- The HTML goes to `POST /forms/chromium/convert/html` as `index.html` with `preferCssPageSize`
  (A4 and margin from the CSS), `printBackground` (table and code backgrounds) and `nativeTaggedPdf`
  (tagged PDF for accessibility; in Gotenberg 9 `generateTaggedPdf` is rejected with 400). A
  30-second timeout keeps a hanging container from holding the request.
- `rehype-document` writes the title as text into `<title>`, serialization escapes special characters.
  Signed in it comes from the request body, in a shared chat from the stored arguments.
- The response sets `Content-Type: application/pdf` and `Cache-Control: no-store`, but no
  `Content-Disposition`: the browser saves through a blob link and the file name comes from the step.

**Shared chats (`shared-chat-document-service.ts`)**

- There is no signed-in user, so the route accepts no Markdown and loads the document through
  `getSharedChatDocument` from the conversation.
- It checks in this order: the shared chat exists and is neither deleted nor blocked; the session
  belongs to invite code and entity; the stored messages contain a tool result (role `tool`) with the
  requested `toolCallId` and `status: 'created'`, and an assistant message's `toolCalls` contain a
  `generate_document` call with the same ID.
- Markdown and title come from that call's arguments, normalized (trimmed) with
  `generateDocumentArgsSchema`. If anything does not match the route answers 403.
- Images and plots in the body are not checked against the conversation. They are limited in size and
  number and pass the sanitizer only as data URLs.

**Operation**

- Gotenberg runs as its own container (`gotenberg/gotenberg:9.5.1-chromium`, port 8002): bound to
  `127.0.0.1` in `docker-compose.local.yml`, no published port in `docker-compose.yml`. The URL comes
  from `GOTENBERG_URL` (`env.ts`, `turbo.json`, `.env.example`).
- Gotenberg has no authentication of its own and must only be reachable inside the internal network.
- Start options disable JavaScript and all network access
  (`--chromium-disable-javascript=true`, `--chromium-deny-private-ips=true`,
  `--chromium-deny-public-ips=true`); local files except `/tmp` are blocked by default.
- `ais-chat-app` waits for a healthy Gotenberg container in `docker-compose.yml`. If it is down the
  app does not start; relaxing this to `service_started` is possible.

**Content in the PDF**

- Formulas: `rehype-katex` with `output: 'mathml'`; Chromium renders MathML in the Gotenberg image
  with DejaVu Math TeX Gyre, so no KaTeX CSS or embedded fonts are needed.
- Font: the PDF uses `Arial, sans-serif`. Arial is usually not installed in the Gotenberg image, so
  Chromium falls back to a metric-compatible font (Liberation Sans). Barlow is not embedded; matching
  the app needs an `@font-face` or the font in the container.
- A missing glyph (for example ☐) shows as a placeholder; it depends on the fonts in the container.
- A line of `___` is a horizontal rule in Markdown, so fill-in lines appear as rules and need own
  styling. `---` between sections and rules directly before headings look disturbing; the model is
  asked in the prompt to avoid them.

## PPTX

```text
Click → markdown-pptx.ts
→ remark-parse → remark-math-extended → remark-gfm (MDAST)
→ split into slides → blocks become units with estimated height → paginate → PptxGenJS
→ only with formulas: open ZIP (JSZip), replace markers with OMML → PPTX blob
```

The presentation is built in the browser like DOCX. Code is in `apps/chat-bot/src/utils/files/pptx/`.

**Slide structure**

- Every `#` and `##` heading and every `---` starts a slide; the heading becomes the slide title.
  Deeper headings stay content of the current slide.
- A first `#` heading with at most one plain text paragraph becomes a title slide with subtitle. A
  heading without content becomes a section slide. If the paragraph contains an image or formula the
  slide stays a normal content slide so nothing is lost.
- Slide titles are placeholders of the slide master (`content`, `title`), so outline view, master
  view and screen readers see them as titles.
- Supported: paragraphs with inline formatting and links, nested and numbered lists, GFM tables,
  quotes (italic, muted color), code blocks, uploaded images, `jsxgraph-json` plots and LaTeX
  formulas (inline and display). HTML in Markdown, footnote definitions and YAML are ignored.

**Layout and pagination**

- Layout `LAYOUT_WIDE` (13.33 × 7.5 in). Fixed sizes: text 20 pt, subheadings 22 pt, code and tables
  14 pt.
- PptxGenJS has no text flow, so each block becomes a unit with an estimated height (characters per
  line from the mean character width). `paginate()` stacks units and starts a continuation slide with
  the same title when the next unit does not fit. The same function splits long tables and repeats
  the header row on each continuation slide; lists are split per item.
- Text boxes are limited to the content area height and use `fit: 'shrink'`, so a single oversized
  block (a long code block) stays on the slide and PowerPoint shrinks the font.
- Images and plots are scaled proportionally into the content area (at most 4.5 in high).

**Design**

- Colors are theme references (`tx1`, `tx2`, `bg1`, `bg2`, `accent1`) and fonts are theme references
  (`+mj-lt`, `+mn-lt`). A different design under "Design" in PowerPoint restyles the whole deck.
- The references resolve against the default theme PptxGenJS writes into `ppt/theme/theme1.xml`
  (`makeXmlTheme()`): the Office color scheme ("Office 2013 - 2022" in PowerPoint) and Calibri
  Light/Calibri. Fonts are documented via `pptx.theme`, the color scheme is an undocumented library
  detail. The mapping `tx1` → `dk1`, `bg1` → `lt1` is fixed by the OOXML standard.

**Formulas**

- PptxGenJS writes only text, no Office math (OMML). Each formula becomes a marker run
  (`@@MATH<n>@@`); after `pptx.write()` the markers are replaced in the slide XML (`pptx-math.ts`).
- LaTeX → MathML with KaTeX (`output: 'mathml'`) → OMML with `mathml2omml`, the same chain as the
  DOCX export. The equation sits in `mc:AlternateContent` with `a14:m`; the fallback holds the LaTeX
  as text. Size and color come from the replaced run, the font is Cambria Math.
- If a formula cannot be converted it stays as LaTeX text; the download does not fail. Without
  formulas the file is not reopened as ZIP.
- Corrections for gaps between KaTeX, `mathml2omml` and PowerPoint:
  - `<annotation>` is removed, otherwise the library logs a `console.warn`.
  - `m:sty="undefined"` is invalid in the OMML schema and removed.
  - `\,` yields an empty text; it becomes a thin space, otherwise spacing is lost ("15,2°C").
  - `^{\circ}` is written as `°`, because PowerPoint shows the empty base as a gap.
  - `mathml2omml` writes a Word-only `<w:rPr/>` per run. Runs are rewritten to `<m:rPr>` plus
    `<a:rPr>` (size, color, font). Without this the slide XML is invalid and PowerPoint reports the
    file as damaged.
  - `mathml2omml` decodes MathML entities and wrote `<` and `&` raw into the XML (for example
    `$\Delta T<0$`), which makes PowerPoint offer a repair. `disableDecode: true` keeps them escaped.
- Each correction was switched off on its own and the slides compared pixel by pixel in PowerPoint;
  the ones without effect (`<semantics>`, `xmlns:w`, duplicate `xmlns:m`) were removed.

**Images and plots**

- Uploaded images are loaded with `PPTX_IMAGE_SIZE` (1000 px) instead of 240 px because they appear
  much larger on a slide. `generated-document-attachment.tsx` sets the size again for shared-chat
  URLs and keeps their access parameters; blob URLs stay unchanged. The shared-chat route allows at
  most 1000 px (`MAX_SCALED_IMAGE_DIMENSION`).
- External image URLs are skipped.

## Security measures

- LLM data is validated with Zod, file names are sanitized and limited, upload images are resolved
  through opaque `attachment://` references and scaled, plot specs are validated before rendering.
- PDF: Zod limits per field, `rehype-sanitize` with `data:`-only `src`, the server builds the HTML
  from Markdown and never accepts client HTML (sanitizing runs before `rehype-katex`), Gotenberg
  without JavaScript and network access, internal network only, timeout per request, signed-in
  users only; shared chats go through the `toolCallId` check.
- PPTX: only resolved upload images are loaded, external URLs are skipped. In the fallback the LaTeX
  is escaped with `he` before it is written into the slide XML; the OMML output is taken without
  decoding so `<` and `&` stay escaped.
- HTML is not sanitized and may contain inline scripts. See the ADR for the open questions.

## Known limits

- DOCX fetches unresolved image targets directly, external URLs included.
- Word does not always pick consistent fallback fonts for symbols.
- PDF: no rate limit; each request occupies Chromium for up to 30 seconds. Arial instead of Barlow.
- PPTX color scheme is an undocumented library detail; a library update can change it silently and
  there is no test on `theme1.xml`.
- PPTX formula post-processing depends on PptxGenJS output (`<a:r>` runs) and `mathml2omml`. Check
  both with a real file in PowerPoint on updates. The replacements are tested only for the cases
  found; constructs such as matrices or `align` environments were not tried systematically.
- PPTX: there is no well-formedness check per slide, only the fallback on exceptions. An invalid
  formula therefore makes PowerPoint offer a repair for the whole file.
- PPTX height estimation is off for very uneven text (long words, many formulas); very long blocks
  are shrunk, not split across slides.
- PPTX was checked in PowerPoint for Windows with running text, lists, quotes, display formulas,
  `<`/`>`/`&`, a plot and a table. Formulas in titles and table cells are converted (unit test, the
  marker sits in an `<a:r>` run) but not checked in PowerPoint. Keynote, LibreOffice Impress and
  PowerPoint for Mac and web were not checked.
- Tests are Mock-based unit tests for tool, file names, image references, DOCX, plot export, PPTX,
  `pdf-service.ts`, both PDF routes, `markdown-pdf.ts` and the shared-chat lookup. There is no test
  with a real Gotenberg and no browser test for the download button after the stream.
