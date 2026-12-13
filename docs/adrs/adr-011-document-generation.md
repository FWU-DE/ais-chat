# ADR-011: Document Generation in the Chat

- **Date:** 2026-12-09
- **Status:** PDF via Gotenberg, PPTX via PptxGenJS, and DOCX and HTML implemented
- **Ticket:** TD-1541
- **Scope:** DOCX, PDF, HTML, and PPTX; ODT is not generated (see Decision)
- **Implementation:** Structure, processes, and details are documented in
  [document-generation.md](../concepts/document-generation.md). This document records what was decided,
  why, and which alternatives were rejected.

## Context

On request, the chatbot should provide documents such as worksheets, summaries, and teaching materials.
The document is displayed below the message with a download button.

The LLM provides the content as Markdown or, for interactive HTML, as a complete HTML document.
The document is generated when the download button is clicked and is currently not stored.

## Decision

### General

- **Client-side and server-side generation:** DOCX, HTML, and PPTX are generated in the browser because
  plot rendering, Canvas, and the existing image URLs with session information are already available there.
  PDF is generated server-side because no satisfactory client-side alternatives were found.
- **`attachment://` references instead of filenames:** This resolves ambiguities caused by duplicate
  filenames and avoids passing internal URLs through to the LLM.
- **Embedding external images:** External images can currently also be embedded. The risk is limited
  because the request is made in the user's browser and only image data is embedded. However, requesting
  external URLs can expose the user's IP address to third parties and should generally be prevented in
  chats in a follow-up.

### DOCX

**Implemented: Package approach (`remark-docx`/`docx`)**

```text
Markdown → Remark/MDAST → remark-docx → DOCX-Blob
```

Advantages:

- already used in the project for export
- supports tables, images, formulas, code, and plots
- possible on the client side
- no external processes

Disadvantages:

- DOCX and PDF layouts may differ

**Server-side DOCX generation** via LibreOffice or a similar tool would be possible, but would require
dedicated containers and add extra load to the server.

### PDF

#### Comparison of alternatives

##### `remark-pdf`

```text
Markdown → Remark/MDAST → remark-pdf/PDFKit → PDF-Blob
```

Advantages:

- possible on the client side
- fits directly into the Remark stack
- no Chromium or server process
- little custom renderer code

Disadvantages:

- problematic under Node 24 in the version used
- tables with cells of different heights can produce layout gaps
- styling of code blocks, page breaks, and tables is difficult to customize
- fonts must be embedded as TTF/Buffer
- less established project

##### `pdfmake`

```text
Markdown → MDAST/DocumentModel → pdfmake → PDF-Blob
```

Advantages:

- possible on the client side
- better table control
- cell heights, borders, and columns can be controlled
- more established than `remark-pdf`

Disadvantages:

- requires a custom MDAST-to-pdfmake converter
- significantly more custom code and maintenance effort
- formulas would only be possible as images; special characters require a dedicated font

`pdfmake` is the best purely client-side alternative; however, its quality for tables, formulas, and
page breaks falls short of the Chromium variant, and the maintenance effort for custom code is not
proportionate to the benefit of client-side generation.

##### DOCX-Konvertierung

```text
Markdown → DOCX → LibreOffice/Collabora → PDF
```

Advantages:

- PDF can look very similar to the DOCX
- good Office compatibility
- tables and page breaks are handled by the Office engine

Disadvantages:

- not purely client-side
- LibreOffice requires large images, temporary documents, and process limits
- Collabora is probably oversized for pure conversion
- requires an additional service or binary

##### PDF: Browser-Druckdialog

```text
HTML → window.print() → Nutzer speichert als PDF
```

Advantages:

- fully client-side
- uses browser fonts and CSS rendering
- no PDF library required

Disadvantages:

- no automatic download
- the user must operate the print dialog, which cannot be integrated directly into the UI

##### HTML + Chromium

```text
Markdown → serverseitig kontrolliertes HTML → Chromium → PDF
```

Advantages:

- very good CSS and table support
- good page breaks and print CSS
- suitable for high-quality document generation

Disadvantages:

- Chromium requires additional runtime infrastructure
- larger Docker image or dedicated PDF service
- higher RAM/CPU usage
- the client must not send arbitrary HTML to the backend

The current approach therefore sends neither HTML nor Markdown to the backend service, only the `toolCallId`
(and validated image data). The HTML is generated server-side with Remark/Rehype from the stored tool call
and then rendered by Chromium.

##### PDF: Chromium deployment options

|                 | Chromium in the app container                                               | Dedicated Playwright container                    | Gotenberg                                |
| --------------- | --------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------- |
| Effort          | low, `playwright-core` plus `chromium` in the image                         | build service, pooling, and timeouts              | ready-made image, configuration only     |
| Image/isolation | app image significantly larger; browser shares process and secrets with app | separate container without app secrets            | separate container without app secrets   |
| Control         | full control (e.g. page context, intercepting requests)                     | full control                                      | only the available options               |
| Operations      | no new component                                                            | dedicated service with updates and crash handling | dedicated service, updates via image tag |
| Scaling         | coupled to the app                                                          | independent                                       | independent, configurable concurrency    |

**Decision**: Use Gotenberg as a dedicated container as long as the HTML arrives at the service already
prepared as before (formulas as MathML, plots as PNG), since this decouples it from the app and provides
the essential functionality out of the box. The service has no separate authentication and must only be
reachable on the internal network; JavaScript and Chromium network access are disabled through startup options.

#### PDF implementation

- **PDF is generated server-side via Gotenberg and Chromium:** Chromium provides the best table, CSS,
  and page-break quality and renders MathML. The client-side alternatives `remark-pdf` and `pdfmake`
  produced significantly worse results for tables, formulas, and page breaks. Gotenberg runs as a dedicated container.
- **Plots and images come from the client:** JSXGraph and Canvas run only in the browser, and the
  image URLs with session information are available there. The server receives data URLs and never
  executes client HTML, since that would introduce a security risk.
- **Only referenced images are transferred:** This prevents errors caused by unused uploads and keeps
  the request within the limits.
- **Content via `toolCallId` instead of Markdown from the client:** The client sends only the call ID.
  The server reads the Markdown and title from the stored tool call. This prevents the endpoint from
  being used as a general-purpose PDF service, and the PDF always matches the displayed document.
  Sending the Markdown and comparing it with the stored arguments was rejected because it transfers more data.
- **Download is only possible after saving:** The conversation is saved at the end of the stream, and
  only then is the download button displayed. If the button appeared earlier, some information would still be missing.
- **API endpoint instead of Server Action:** A Server Action could return a `Uint8Array` unchanged.
  However, the request limit of 1 MB is a problem because images and plots are included in the body as Base64.
  Using an action would require increasing `serverActions.bodySizeLimit` globally.

### HTML

Static HTML is generated without JavaScript and can be opened locally. It is suitable for
text, tables, images, and CSS, but not for interactive applications.

Interactive HTML is generated as a complete HTML document with executable JavaScript. The format
is therefore not fully trustworthy.

**Implementation:** The LLM directly generates interactive HTML. The system prompt instructs the model
to briefly point this out in its response. This is not a technical safeguard, but since code blocks in
the application also have no additional safeguards and no code is executed directly in the application,
the risk is considered acceptable.

### PPTX

#### Comparison of alternatives

PptxGenJS is implemented. The following alternatives were evaluated:

| Alternative      | Assessment                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------- |
| PptxGenJS        | runs in the browser, maintained, masters and placeholders; no text flow, no OMML formulas |
| `officegen`      | no longer maintained                                                                      |
| `pptx-automizer` | Node only, works with template documents; does not fit client-side generation             |
| `OfficeCLI`      | see below; server component, not a replacement for the slide mapper                       |
| Pandoc           | built-in slide splitting and OMML formulas, but requires a binary, server path, and GPL   |
| Marp CLI         | standard PPTX consists of images of the slides; editable mode is experimental             |
| Gotenberg        | the LibreOffice route only converts to PDF and does not create PPTX                       |

**Pandoc:** This requires a binary or a container, which means another server path; images and plots
would have to be sent by the browser as with PDF. The layout is very limited for complex content.

**Marp CLI:** The standard output consists of pre-rendered images that are not editable in PowerPoint;
the editable mode also requires LibreOffice Impress and has lower rendering fidelity. Marp also requires
its own browser.

**OfficeCLI:** A self-contained binary that generates PPTX and DOCX without Office. It supports formulas
with LaTeX input, charts, notes, and themes. Arguments against it are: server rather than client,
no HTTP interface, the slide mapper would still be needed, and according to its documentation it is
designed as a single-user tool. It could be an alternative if more complex designs, animations, etc.
are required in the future that PptxGenJS cannot provide.

Originally, formulas were going to be inserted as images because PptxGenJS cannot write formulas. The
OMML approach (see Decisions) makes Pandoc and OfficeCLI less necessary in this area.

#### PPTX implementation

- **PPTX with PptxGenJS in the browser:** The library runs client-side, is maintained, and provides
  master slides, tables, images, and placeholders. Plots, Canvas, and image URLs with session information
  are already available in the browser as with DOCX; no server infrastructure is required.
- **Slide rules in Markdown instead of a dedicated slide format:** The model provides regular Markdown
  with `#`/`##`/`---` as slide breaks. A JSON slide model would be more precise, but the model writes
  Markdown more reliably.
- **Slides as images rejected:** Rendering each slide as an HTML image (the Marp standard) would avoid
  layout code, but the text would not be editable in PowerPoint.
- **Editable formulas instead of formula images:** Teachers should be able to modify formulas in PowerPoint.
  For this purpose, OMML is written into the slide XML documents afterward. Formula images would be more
  robust and would not require XML post-processing, but they would not be editable. `mathml2omml` converts
  MathML to OMML, but not Markdown, so custom code is required for this.
- **One master design:** There is one master design that can be customized in PowerPoint. To allow the
  design to be switched for all slides in PowerPoint, we provide the color palette expected by PowerPoint.

### ODT

**ODT is not generated:** Since generating ODT documents would involve considerable additional effort
(either a custom parser or another container with LibreOffice or a similar tool), it was decided that
it is sufficient for users to generate a DOCX document, which can then be saved as an ODT document.

Alternatives:

The LibreOffice route in Gotenberg only converts to PDF, meaning that converting DOCX to ODT would
require a dedicated LibreOffice service, Pandoc, or `libreoffice-convert` in the app image. The latter
would significantly increase the image size and start a process for each conversion; `docker exec` in
the Gotenberg container is not an option because it would require access to the Docker socket.

A dedicated client-side writer that maps the Markdown syntax tree to ODF XML and packages it as a ZIP
would be preferable. Formulas would be the most complex part. This would again require custom code and
ongoing maintenance. A server-side service would require another separate container.

## Consequences

- DOCX, HTML, and PPTX generation requires no additional server infrastructure. Plot rendering, Canvas,
  and session-bound image URLs remain available in the browser.
- PDF generation introduces a Gotenberg container, Gotenberg must not be exposed outside the internal network.
- The PDF endpoint accepts a `toolCallId` and validated image data rather than arbitrary Markdown or HTML.
  The server loads the stored content, so the generated PDF matches the displayed document and client HTML is never executed.
- The download button is shown only after the conversation has been saved. PDF generation still depends on
  the client supplying the referenced plot and image data within the request-size limits.
- Interactive HTML can contain executable JavaScript and must therefore be treated as untrusted content.
- PPTX remains editable, but its layout follows Markdown slide rules and
  formulas require OMML post-processing.
- ODT is not generated directly. Users must generate DOCX first and convert or save it separately as ODT.
