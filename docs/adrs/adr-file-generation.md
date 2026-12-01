# ADR: Dateigenerierung im Chat

- **Status:** DOCX und HTML umgesetzt (#1690, #1691), PDF über Gotenberg (#1713), PPTX
  über PptxGenJS (#1804)
- **Ticket:** TD-1541
- **Scope:** DOCX, PDF, HTML und PPTX; ODT wird nicht erzeugt (siehe Entscheidungen)
- **Umsetzung:** Aufbau, Abläufe und Details stehen in
  [file-generation.md](../concepts/file-generation.md). Dieses Dokument hält fest, was entschieden
  wurde, warum und welche Alternativen verworfen wurden.

## Kontext

Der Chatbot soll auf Anfrage Dateien wie Arbeitsblätter, Zusammenfassungen und Unterrichtsmaterial
anbieten. Vor der Generierung soll das LLM Format und Inhalt klären. Die Datei wird unterhalb der
Assistentenantwort mit Dateiname, Dateiformat und Download-Button angezeigt.

Das LLM liefert den Inhalt als Markdown oder bei interaktivem HTML als vollständiges HTML-Dokument.
Die Datei wird beim Klick auf den Download-Button erzeugt und derzeit nicht gespeichert.

## Entscheidungen

### Allgemein

- **Clientseitige Erzeugung:** DOCX, HTML und PPTX werden im Browser erzeugt, weil Plot-Rendering,
  Canvas und die vorhandenen Bild-URLs mit Session bereits dort verfügbar sind. Es entsteht keine
  neue Serverinfrastruktur.
- **Inhalt im Tool-Call statt im Tool-Ergebnis:** Der Inhalt wird nicht doppelt gespeichert und ist
  nach einem Reload aus der AI Activity wiederherstellbar. Das Tool-Ergebnis bleibt auf `status`,
  `fileName` und `format` beschränkt.
- **Opake `attachment://`-Referenzen statt Dateinamen:** löst Mehrdeutigkeiten bei gleichen
  Dateinamen und vermeidet das Durchreichen interner URLs an das LLM.
- **Titel im AI-Activity-Step:** `title` wird zusätzlich zum Dateinamen gespeichert, statt ihn aus
  dem bereinigten und gekürzten Dateinamen zurückzurechnen. Das Feld ist optional, damit gespeicherte
  Steps gültig bleiben; ohne Titel verwendet das PDF `Dokument`.
- **Gemeinsame Hilfsfunktion `getValidPlotSpec`:** ersetzt dieselbe Prüfung an mehreren Stellen in
  DOCX und PDF. `parsePlotSpec` bleibt für Aufrufer erhalten, die die Fehlermeldung brauchen.
- **Formeln, Plots und Symbole im Dokument:** LaTeX wird über `remark-math-extended` übernommen.
  Plots (`jsxgraph-json`) werden im Browser zu PNG gerendert und als Bild eingebettet. Das Modell
  soll das Ergebnis von `create_plot` unverändert als Codeblock in den Dokumentinhalt übernehmen und
  Werte nicht nur als Tabelle beschreiben.

### Prompt und Antwortverhalten

- **Formathinweise in der Tool-Beschreibung, Format- und Antwortregeln im System-Prompt:** Mit vier
  Formaten wurde der System-Prompt-Abschnitt zu lang und wird nur gebraucht, wenn das Tool
  aufgerufen wird. Die Frage nach dem Format muss das Modell aber stellen, bevor es das Tool wählt;
  steht sie in der Tool-Beschreibung, rieten Modelle (besonders Claude) das Format. Die Regeln nach
  dem Erstellen bleiben im System-Prompt, weil die letzte Agent-Iteration ohne Tool-Definitionen
  läuft (`packages/ai-core/src/chat/agent-loop.ts`) und sonst Download-Links oder fehlende
  HTML-Warnungen möglich wären. Der Ort wurde mit einem Modellvergleich gemessen (11 Modelle,
  9 Szenarien, je 3 Wiederholungen, Prompt-Variante gegen Tool-Beschreibung; Heuristik-Prüfungen auf
  dem Inhalt, Plot-Tool gemockt): Alle Prüfungen bestanden 67 % (System-Prompt), 65 %
  (Tool-Beschreibung 1:1) und 69 % (Tool-Beschreibung mit der Format-Regel im System-Prompt);
  paarweise 24 schlechtere gegen 29 bessere Gespräche, also kein messbarer Unterschied. Ohne die
  Regel fiel das Nachfragen nach dem Format von 25 auf 19 von 33. Drei Modelle (`Llama-3.1-405B`,
  `Llama-3.1-8B`, `Mistral-Nemo`) waren lokal nicht erreichbar. Das Eval-Skript ist nicht im Repo
  (liegt lokal im Stash).
- **Verbot von Trennlinien nur für PDF:** In PPTX ist `---` ein gewollter Folienumbruch. Der Hinweis
  steht deshalb am Anfang der Tool-Beschreibung und in der Beschreibung von `content`, weil Modelle
  sonst den allgemeinen Formatregeln des System-Prompts folgen.
- **Trennlinien über den Prompt, nicht über Server-Code:** Eine frühere Funktion entfernte `---`
  und Linien vor Überschriften aus dem Syntaxbaum und hängte Schreiblinien an Listenpunkte. Sie
  wurde zugunsten einer Prompt-Regel entfernt. Hält sich das Modell nicht daran, erscheinen die
  Linien im PDF, und Schreiblinien nach Listen stehen nicht mehr eingerückt.
- **Antwortverhalten steht im System-Prompt, nicht im Tool-Ergebnis:** Nach einem erfolgreichen
  Aufruf soll das Modell nur kurz bestätigen und keinen Download-Link schreiben. Beobachtung: Modelle
  schreiben trotzdem gelegentlich Links wie `sandbox:/mnt/data/<Datei>.docx`, weil der Dateiname im
  Tool-Ergebnis dazu einlädt. Ein Hinweis im Tool-Ergebnis wirkte in Tests zuverlässiger, wurde aber
  nicht übernommen. Falls das Problem bestehen bleibt, ist das die nächste Stellschraube
  (alternativ: Dateiname aus dem Ergebnis entfernen).

### DOCX und HTML

- **Statische Imports der Renderer:** `generated-document-format.ts` (serverfähig) und
  `generated-document.ts` (nur Client) sind getrennt; dadurch ist kein dynamischer Import nötig, um
  den DOCX-Stack aus dem Server-Code herauszuhalten. Die Auswirkung auf die Bundle-Größe ist nicht
  gemessen.
- **Ein Renderer für Export und Generierung:** Konversationsexport und `generate_document` teilen
  sich `markdownToDocxBlob`, damit Styles, Formeln, Plots und Bilder einheitlich bleiben.
- **Keine Allowlist für Bild-URLs in DOCX:** Die frühere Allowlist mit HTML-Normalisierung war
  komplex und fehleranfällig. Nicht aufgelöste Referenzen werden direkt per `fetch` geladen; damit
  können auch externe Bilder eingebettet werden. Das Risiko ist begrenzt, weil der Abruf im Browser
  der Nutzerin oder des Nutzers stattfindet und nur Bilddaten eingebettet werden. Ein Abruf
  externer URLs kann jedoch die IP-Adresse gegenüber Dritten offenlegen.
- **HTML als vollständiges Dokument:** Das LLM liefert bei `format: html` ein vollständiges
  HTML-Dokument. Der Client muss kein Markdown rendern und keinen iframe-Wrapper erzeugen.
- **Portabilität von HTML-Bildern:** Aufgelöste Upload-Bilder werden als Base64-Daten eingebettet,
  weil relative API-URLs beim Öffnen über `file://` nicht funktionieren und Blob-URLs nur während
  der ursprünglichen Browsersitzung gültig sind.

### PDF

- **PDF serverseitig über Gotenberg:** Chromium liefert die beste Tabellen-, CSS- und
  Seitenumbruchqualität und rendert MathML ohne Schriften. Die Alternativen `remark-pdf` und
  `pdfmake` (clientseitig) blieben bei Tabellen, Formeln und Seitenumbrüchen zurück. Gotenberg läuft
  als eigener Container ohne App-Secrets (siehe Betriebsvarianten).
- **Plots und Bilder kommen vom Client:** JSXGraph und Canvas laufen nur im Browser, und die
  Bild-URLs mit Session sind dort verfügbar. Der Server bekommt Markdown plus Data-URLs und führt
  nie Client-HTML aus.
- **Nur referenzierte Bilder werden übertragen:** verhindert Fehler durch unbenutzte Uploads und
  hält die Anfrage unter den Limits.
- **Autorisierung in Shared Chats über die `toolCallId`:** Der Client sendet nur die ID des
  Aufrufs. Der Server liest Markdown und Titel aus dem gespeicherten, erfolgreichen
  `generate_document`-Aufruf der Unterhaltung. Das verhindert, dass der anonyme Endpunkt als freier
  PDF-Dienst genutzt wird, ohne dass Inhalte verglichen werden müssen. Verworfen wurden zwei
  Varianten: Der Prototyp suchte nach ```document-Blöcken im Nachrichtentext und lehnte dadurch
  jeden Download mit 403 ab. Das Markdown mit den gespeicherten Argumenten zu vergleichen überträgt
  mehr Daten und muss Normalisierungsfälle (Trimmen) prüfen.
- **Download erst nach dem Speichern:** Die Unterhaltung wird am Ende des Streams gespeichert. Würde
  der Button früher erscheinen, lehnte der Server einen frühen Klick mit 403 ab. Deshalb wird der
  Anhang erst nach dem Stream angezeigt. Bricht ein Stream ab, ist die Anzeige nicht geprüft.
- **API-Endpunkt statt Server Action:** Eine Server Action könnte ein `Uint8Array` unverändert
  zurückgeben (im Dev-Modus gemessen, ohne Base64-Aufschlag). Das Hindernis ist das Request-Limit von
  1 MB (`Body exceeded 1 MB limit` ab etwa 1,1 MB), weil Bilder und Plots als Base64 im Body liegen.
  Mit einer Action müsste `serverActions.bodySizeLimit` global angehoben werden. Offen ist, ob das
  Team trotzdem Actions bevorzugt; andere anonyme Dateiendpunkte (`files`, `speech/stream`) sind
  Routen, aber aus anderen Gründen (Streams, Bild-URLs).
- **Dokumentgerüst über `rehype-document`:** Ersetzt ein eigenes HTML-Template samt Titel-Escaping.
  Die Styles liegen getrennt in `pdf-styles.ts`. Das Paket ist ESM-only, was für die Server-Pipeline
  unproblematisch ist.

### PPTX

- **PPTX mit PptxGenJS im Browser:** Die Bibliothek läuft clientseitig, wird gepflegt und bringt
  Masterfolien, Tabellen, Bilder und Platzhalter mit. Plots, Canvas und Bild-URLs mit Session sind
  wie bei DOCX bereits im Browser verfügbar; es entsteht keine Serverinfrastruktur. Alternativen
  siehe Variantenvergleich.
- **Folienregeln im Markdown statt eigenem Folienformat:** Das Modell liefert normales Markdown
  mit `#`/`##`/`---` als Folienumbruch. Ein JSON-Folienmodell wäre präziser, das Modell schreibt
  Markdown aber zuverlässiger, und der vorhandene Parser- und Plot-Stack bleibt nutzbar.
- **Folien als Bilder verworfen:** Das Rendern jeder Folie als HTML-Bild (Marp-Standard) würde den
  Layoutcode sparen, aber der Text wäre in PowerPoint nicht editierbar. Der Umfang des eigenen
  Codes (Markdown-Mapping, Foliengrenzen, Höhenschätzung, Bildgrößen) ist der Preis dafür; er ist
  vergleichbar mit `markdown-docx.ts`.
- **Eigene Höhenschätzung und Paginierung:** PptxGenJS bricht Text nicht um und meldet keine
  Höhen. Die Schätzung über Zeichenzahlen ist ungenau, reicht aber zum Stapeln und Umbrechen;
  `fit: 'shrink'` und die Höhenbegrenzung fangen Abweichungen ab. Ein Messen im DOM wäre genauer,
  hängt aber von Schriften ab, die im Browser nicht sicher vorhanden sind.
- **Eigene Tabellenaufteilung statt `autoPage`:** PptxGenJS legt bei langen Tabellen selbst
  Folgefolien an, aber ohne den Titel-Platzhalter (der Zugriff darauf, `newAutoPagedSlides`, ist
  undokumentiert). Folgeinhalt nach der Tabelle landete außerdem auf der ersten Folie, und die
  Umbruchstellen sind nicht vorhersagbar. Deshalb teilt `paginate()` Tabellen selbst auf und legt
  Folgefolien mit demselben Titel an.
- **Editierbare Formeln statt Formelbilder:** Lehrkräfte sollen Formeln in PowerPoint anpassen
  können. Dafür wird OMML nachträglich in die Folien-XMLs geschrieben. Formeln als Bilder wären
  robuster und ohne XML-Nachbearbeitung möglich, aber nicht editierbar. Die Nachbearbeitung hängt
  vom Ausgabeformat von PptxGenJS (`<a:r>`-Runs) ab und ist mit Unit-Tests abgesichert.
- **KaTeX und `mathml2omml` statt eigener Konvertierung:** Beide sind schon im Projekt (Chat-Anzeige
  bzw. über `remark-docx`). Die bekannten Ausgabefehler werden per Ersetzung korrigiert, statt eine
  eigene LaTeX-zu-OMML-Umwandlung zu bauen. `mathml2omml` wandelt nur MathML in OMML um, nicht
  Markdown; Marker, Schrift, Größe und Fallback bleiben unser Code, weil PptxGenJS keine Formeln
  kennt.
- **Kein MathJax-Weg wie bei `remark-docx`:** Dessen Umwandlung (LaTeX → MathJax → MathML → OMML)
  ist eine interne Funktion; exportiert wird nur das fertige Plugin, das `docx`-Objekte liefert, und
  `exports` in der `package.json` sperrt tiefe Importe. Ein eigener MathJax-Aufbau (`@mathjax/src`,
  kein direkter Bestandteil von `chat-bot`) würde nur KaTeX ersetzen, `mathml2omml` bliebe, und das
  Bundle wüchse. Ob die Korrekturen mit MathJax entfielen, ist nicht getestet.
- **Ein Design statt wählbarer Designs:** Zunächst wählte das Modell über den Parameter `design`
  zwischen mehreren festen Farbschemata (u. a. mit App-Farben). Damit sie sich in PowerPoint unter
  „Entwurf > Farben“ umschalten lassen, schrieb ein Patch eine eigene Palette in `theme1.xml`. Am Ende
  blieb nur das Office-Design; die Farben sind Theme-Verweise, und Lehrkräfte wählen ein anderes
  Design in PowerPoint. Der Patch schrieb damit exakt die Standardfarben, die PptxGenJS ohnehin
  schreibt, und wurde samt Parameter entfernt. Ein eigenes Design (z. B. App-Farben) würde ihn
  wieder erfordern. Für entfernte Designnamen gibt es keinen Fallback, weil sie nie veröffentlicht
  waren.
- **Titelbild entfernt:** Ein Bild direkt unter der ersten Überschrift füllte zunächst die
  Titelfolie (zugeschnitten, mit Abdunklung). Das wurde gestrichen; ein Hintergrundbild kann die
  Lehrkraft in PowerPoint selbst setzen. Im Modellvergleich hielten kleine Modelle (`gpt-5-nano`,
  Llama-3.3-70B) die Konvention ohnehin schlecht ein.
- **Grenzen von PptxGenJS (geprüft an Version 4.0.1):** Es schreibt Objekte an feste Koordinaten.
  Ein Master hat Hintergrund, Objekte und Platzhalter, aber keine mehreren Layouts. `pptx.theme`
  setzt nur Schriften; Farb-, Effekt- und Formatschema sind fest. Vorlagen laden oder bestehende
  Dateien lesen geht nicht. `addChart` erzeugt echte, editierbare Diagramme; sie wären eine
  Alternative zu Plot-Bildern, aber ein anderes Feature, weil JSXGraph-Zeichnungen keine
  Balken- oder Liniendiagramme sind.

### ODT

- **ODT wird nicht erzeugt:** Fragt jemand danach, soll das Modell sagen, dass das nicht möglich ist,
  und stattdessen DOCX anbieten, das sich in LibreOffice o. Ä. öffnen und als ODT speichern lässt.
  Die Prompt-Anpassung liegt auf `feat/TD-1541-odt-prompt` (basiert auf `main`, nicht auf PPTX) und
  ist nicht auf dem PPTX-Branch.

## Variantenvergleich

### DOCX

**Bestehender Package-Ansatz (`remark-docx`/`docx`)**

```text
Markdown → Remark/MDAST → remark-docx → DOCX-Blob
```

Vorteile:

- bereits im Projekt vorhanden
- Tabellen, Bilder, Formeln, Code und Plots werden unterstützt
- clientseitig möglich
- keine externen Prozesse

Nachteile:

- Teile des bestehenden Exports verwenden Browser-APIs
- Word kann bei unbekannten Fonts Ersatzschriften verwenden
- DOCX- und PDF-Layout können voneinander abweichen
- Bilder müssen über erlaubte Upload-Referenzen geprüft werden

**Serverseitige DOCX-Erzeugung** wäre langfristig möglich, erfordert aber eine serverfähige Pipeline
für DOM, Canvas und Plot-Rendering.

### PDF: `remark-pdf`

```text
Markdown → Remark/MDAST → remark-pdf/PDFKit → PDF-Blob
```

Vorteile:

- clientseitig möglich
- passt direkt zum Remark-Stack
- kein Chromium und kein Serverprozess
- wenig eigener Renderer-Code
- MIT-Lizenz

Nachteile:

- unter Node 24 in der verwendeten Version problematisch
- Tabellen mit unterschiedlich hohen Zellen können Layoutlücken erzeugen
- eingeschränkte Kontrolle über Codeblöcke, Seitenumbrüche und Tabellen
- Fonts müssen als TTF/Buffer eingebettet werden
- weniger etabliertes Projekt

### PDF: `pdfmake`

```text
Markdown → MDAST/DocumentModel → pdfmake → PDF-Blob
```

Vorteile:

- clientseitig möglich
- bessere Tabellenkontrolle
- Zellhöhen, Rahmen und Spalten können gesteuert werden
- Kopf-/Fußzeilen, Seitenzahlen und Inhaltsverzeichnisse möglich
- MIT-Lizenz und etablierter als `remark-pdf`

Nachteile:

- eigener MDAST-zu-pdfmake-Konverter erforderlich
- mehr eigener Code und Tests
- DOCX und PDF müssen separat interpretiert werden
- Fonts und Sonderzeichen müssen weiterhin behandelt werden
- Formeln wären nur als Bild möglich, Sonderzeichen brauchen eine eigene Schrift

Dafür entfällt jeder Serverprozess, und Shared Chats benötigen keine zusätzliche Server-Route.
`pdfmake` ist die beste rein clientseitige Alternative; die Qualität für Tabellen, Formeln und
Seitenumbrüche bleibt aber hinter der Chromium-Variante zurück.

### PDF: HTML + Chromium

```text
Markdown → serverseitig kontrolliertes HTML → Chromium → PDF
```

Vorteile:

- sehr gute CSS- und Tabellenunterstützung
- gute Seitenumbrüche und Print-CSS
- HTML- und PDF-Darstellung können dieselbe Stylingbasis verwenden
- geeignet für hochwertige Arbeitsblätter

Nachteile:

- Chromium und `playwright-core` benötigen zusätzliche Runtime-Infrastruktur
- größeres Docker-Image oder eigener PDF-Service
- höherer RAM-/CPU-Verbrauch
- Browserprozesse, Timeouts und Parallelität müssen verwaltet werden
- Client darf nicht beliebiges HTML an das Backend senden

Die aktuelle Variante sendet daher nur Markdown, Titel und geprüfte Bilddaten an den Backend-Service.
Das HTML wird erst serverseitig mit Remark/Rehype erzeugt und anschließend von Chromium gerendert.

### PDF: Betriebsvarianten für Chromium

|                 | Chromium im App-Container                                                | Eigener Playwright-Container                     | Gotenberg                               |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------ | --------------------------------------- |
| Aufwand         | gering, `playwright-core` plus `chromium` im Image                       | Service, Pooling, Timeouts selbst bauen          | fertiges Image, nur konfigurieren       |
| Image/Isolation | App-Image deutlich größer, Browser teilt Prozess und Secrets mit der App | eigener Container ohne App-Secrets               | eigener Container ohne App-Secrets      |
| Kontrolle       | volle Kontrolle (z. B. Seitenkontext, Requests abfangen)                 | volle Kontrolle                                  | nur die angebotenen Optionen            |
| Betrieb         | keine neue Komponente                                                    | eigener Dienst mit Updates und Absturzbehandlung | eigener Dienst, Updates über Image-Tag  |
| Skalierung      | an die App gekoppelt                                                     | unabhängig                                       | unabhängig, Parallelität konfigurierbar |

Empfehlung des Prototyps: Gotenberg als eigener Container, solange das HTML wie bisher fertig beim
Service ankommt (Formeln als MathML, Plots als PNG). Ein eigener Playwright-Service lohnt sich nur,
wenn serverseitiges Rendering im Seitenkontext nötig wird.

Die Prototypen liegen auf den Branches `feat/TD-1541-generate-docx-html-chromium-pdf` (Chromium,
Gotenberg) und `feat/TD-1541-generate-docx-html-pdfmake`. Gotenberg wurde mit
`gotenberg/gotenberg:9.5.1-chromium` getestet. Der Service hat keine eigene Authentifizierung und
darf nur im internen Netz erreichbar sein; JavaScript und Netzwerkzugriff von Chromium werden per
Startoptionen abgeschaltet.

### PDF: DOCX-Konvertierung

```text
Markdown → DOCX → LibreOffice/Collabora → PDF
```

Vorteile:

- PDF kann sehr ähnlich zum DOCX aussehen
- gute Office-Kompatibilität
- Tabellen und Seitenumbrüche werden von der Office-Engine verarbeitet

Nachteile:

- nicht rein clientseitig
- LibreOffice benötigt große Images, Temp-Dateien und Prozesslimits
- Collabora ist für reine Konvertierung wahrscheinlich überdimensioniert
- zusätzlicher Service oder Binary-Betrieb

### PDF: Browser-Druckdialog

```text
HTML → window.print() → Nutzer speichert als PDF
```

Vorteile:

- vollständig clientseitig
- nutzt die Browser-Fonts und CSS-Darstellung
- keine PDF-Bibliothek notwendig

Nachteile:

- kein automatischer Download
- Nutzer muss den Druckdialog bedienen
- Browser-/Druckereinstellungen beeinflussen das Ergebnis

### HTML

Statisches HTML wird ohne JavaScript erzeugt und kann lokal geöffnet werden. Es eignet sich für
Text, Tabellen, Bilder und CSS, aber nicht für interaktive Apps.

Interaktives HTML wird als vollständiges HTML-Dokument mit Inline-JavaScript erzeugt und ohne
zusätzlichen Wrapper heruntergeladen. Beim lokalen Öffnen wird JavaScript ausgeführt. Das Format ist
deshalb nicht vollständig vertrauenswürdig; der System-Prompt weist das Modell an, in der Antwort
kurz darauf hinzuweisen (umgesetzt auf `feat/TD-1541-add-warning-to-html-generation`). Das ist eine
Bitte an das Modell und keine technische Absicherung.

### PPTX

Umgesetzt ist PptxGenJS. Geprüfte Alternativen:

| Variante            | Bewertung                                                                              |
| ------------------- | -------------------------------------------------------------------------------------- |
| PptxGenJS           | läuft im Browser, gepflegt, Master und Platzhalter; kein Textfluss, keine OMML-Formeln |
| `officegen`         | wird nicht mehr gepflegt                                                               |
| `pptx-automizer`    | nur Node, arbeitet mit Vorlagen-Dateien; passt nicht zur clientseitigen Erzeugung      |
| `remark-pptx` o. ä. | kein brauchbares Gegenstück zu `remark-docx` gefunden                                  |
| `OfficeCLI`         | siehe unten; Serverbaustein, kein Ersatz für den Folienmapper                          |
| Pandoc              | Folienaufteilung und OMML-Formeln eingebaut, aber Binary, Server-Pfad und GPL          |
| Marp CLI            | Standard-PPTX besteht aus Bildern der Folien; editierbarer Modus experimentell         |
| Gotenberg           | die LibreOffice-Route wandelt nur in PDF um, erzeugt kein PPTX                         |

Alle Angaben zu Alternativen stammen aus READMEs und Handbüchern; ausprobiert wurde keine.

**Pandoc:** Formeln, Notizen und Folienaufteilung (`--slide-level`) sind eingebaut, das Layout
lässt sich über eine `reference.pptx` anpassen. Dafür benötigt es ein Binary oder einen Container,
also wieder einen Serverpfad mit Limits und Shared-Chat-Prüfung; Bilder und Plots müssten wie bei
PDF vom Browser mitgeschickt werden. Die GPL-Lizenz müsste geprüft werden, und das Layout wirkt
bei komplexen Inhalten schnell generisch. Für die reine clientseitige DOCX/PDF-Generierung passt es
nicht gut.

**Marp CLI:** Die Standardausgabe sind vorgerenderte Bilder, die in PowerPoint nicht editierbar sind;
der editierbare Modus braucht zusätzlich LibreOffice Impress und hat geringere Wiedergabetreue. Marp
braucht außerdem einen eigenen Browser, Gotenberg lässt sich dafür nicht nutzen.

**OfficeCLI:** Ein selbstenthaltenes Binary (Apache-2.0), das PPTX, DOCX und XLSX ohne Office
erzeugt. Es kennt Formeln mit LaTeX-Eingabe, Diagramme, Notizen und Themes, prüft Dateien gegen das
OpenXML-Schema (`validate`) und meldet Probleme wie Textüberlauf (`view issues`). Dagegen sprechen:
Server statt Client (Endpunkt, Limits, Shared-Chat-Prüfung, Plots und Bilder vom Browser), keine
HTTP-Schnittstelle (ein Wrapper wäre unser Code), der Folienmapper bliebe nötig, Auto-Update des
Binarys (abschaltbar mit `OFFICECLI_SKIP_UPDATE=1`, Version pinnen) und ein Hinweis, dass es als
Einzelnutzer-Werkzeug konzipiert ist (nicht gelesen, bei anonymen Shared Chats zu klären). Image-
Größe, Laufzeit und Qualität der Folien sind unbekannt. Ein Vergleichstest (dieselbe Präsentation
mit OfficeCLI und PptxGenJS) wurde vorgeschlagen, aber nicht gemacht.

Ursprünglich sollten Formeln als Bilder eingefügt werden, weil PptxGenJS keine Formeln schreibt. Der
Weg über OMML (siehe Entscheidungen) macht Pandoc und OfficeCLI an dieser Stelle weniger nötig.

Neue Abhängigkeiten in `apps/chat-bot` (exakt gepinnt): `pptxgenjs` 4.0.1 (MIT), `jszip` 3.10.2
(MIT oder GPL-3.0-or-later; PptxGenJS bringt es mit, hier für die Formel-Nachbearbeitung direkt
eingetragen) und `mathml2omml` 0.5.0 (LGPL-3.0-or-later; vorher nur indirekt über `remark-docx`, jetzt
direkt). Die Lizenz sollte vor dem Merge geprüft werden. KaTeX wird schon für die Chat-Anzeige
verwendet.

### ODT

Gotenberg hilft nicht weiter: Die LibreOffice-Route wandelt nach unserem Kenntnisstand nur in PDF
um (in der verwendeten Version 9.5.1 noch zu prüfen). Eine Umwandlung von DOCX nach ODT braucht
eine Office-Engine, also einen eigenen LibreOffice-Dienst (z. B. unoserver), Pandoc oder
`libreoffice-convert` im App-Image. Letzteres vergrößert das Image stark und startet pro Umwandlung
einen Prozess; `docker exec` in den Gotenberg-Container scheidet aus, weil dafür der Docker-Socket
nötig wäre.

Bevorzugt wäre ein eigener clientseitiger Writer, der den Markdown-Syntaxbaum in ODF-XML
(`content.xml`, `styles.xml`, `Pictures/`) abbildet und als ZIP verpackt. Formeln (eingebettete
MathML-Objekte) wären der aufwendigste Teil. Ein erster Schritt ohne Formeln wäre deutlich kleiner.
Ein serverseitiger Dienst käme nur in Frage, wenn die Qualität bei Formeln und Layout wichtiger ist
als weniger Infrastruktur; er braucht dieselben Schutzmaßnahmen wie Gotenberg und für Shared Chats
dieselbe Verifikation. Pandoc unterstützt ODT, braucht aber ein Binary, Temp-Dateien und je nach
PDF-Engine zusätzliche Infrastruktur.

## Sicherheit

Umgesetzte Maßnahmen stehen in [file-generation.md](../concepts/file-generation.md). Offen
beziehungsweise Ziel:

- DOCX lädt nicht aufgelöste Bildziele direkt, also auch externe URLs. Falls nur Chat-Uploads erlaubt
  sein sollen, muss das in `createDocxOptions` eingeschränkt werden.
- HTML wird nicht sanitisiert und darf Inline-Scripts enthalten. Beim lokalen Öffnen können diese
  Scripts ausgeführt werden. Eine Sanitization für statisches HTML oder eine belastbare Sandbox für
  interaktives HTML ist offen.
- Für persistente Dateien sind zusätzlich Ownership, S3-Upload, Download-Autorisierung und Cleanup
  bei Chatlöschung erforderlich.
- Ein Sandbox-Iframe verhindert nicht, dass der eigene Code navigiert, etwa mit
  `location.replace('https://…?d=' + …)`. Damit könnten Dokument- und Bilddaten abfließen. Auch
  `<meta http-equiv="refresh">` kann navigieren und sollte entfernt werden.
- Die CSP-Direktive `navigate-to` ist nach unserem Kenntnisstand in den gängigen Browsern nicht
  umgesetzt und deshalb keine verlässliche Maßnahme. Eine tragfähige Navigationsgrenze muss zuerst
  browserseitig verifiziert werden; bis dahin ist das Risiko zu dokumentieren oder die Ausführung von
  Skripten einzuschränken.

## Offene Fragen

- Sollen generierte Dateien dauerhaft in S3 gespeichert werden?
- Soll das PDF dieselbe Schrift wie die App (Barlow) erhalten, und wie kommt sie in den Container?
- Sollen externe Bild-URLs im PDF unterstützt werden (Abruf im Browser per `fetch` und Einbetten,
  begrenzt durch CORS)? Sollen sie in DOCX erlaubt bleiben?
- Soll interaktives HTML dauerhaft unterstützt oder als experimentelles Format gekennzeichnet werden?
- Wie begrenzen wir Navigation und Datenabfluss in interaktivem HTML verlässlich, wenn `navigate-to`
  nicht greift?
- Wie werden Sonderzeichen in Word zuverlässig dargestellt (Symbolschrift, eingebettete Schrift,
  `w:sym` oder Prompt-Regel für Checkboxen wie `[ ]`/`[x]`)? Reicht die Symbolschrift für Text und
  Inline-Code, oder müssen auch Codeblöcke (Shiki) abgedeckt werden?
- Wie verhindern wir, dass Modelle nach dem Tool-Aufruf trotzdem Download-Links schreiben (siehe
  Entscheidung zum Antwortverhalten)?
- Rate-Limit pro Nutzerin, Nutzer oder Einladungscode für die PDF-Routen: Jede Anfrage belegt
  Chromium bis zu 30 Sekunden.
- Shared Chats bieten `generate_document` an. Ältere Unterhaltungen ohne gespeicherte Tool-Ergebnisse
  (Rolle `tool`) würden bei PDF mit 403 abgelehnt; ist das akzeptabel?
- Soll der angemeldete PDF-Pfad ebenfalls über die `toolCallId` laufen? Dort sendet der Client
  weiterhin beliebiges Markdown; die Anfrage ist durch die Anmeldung und Zod-Limits begrenzt.
- Sollen Server Actions statt API-Endpunkten verwendet werden? Dafür müsste das Request-Limit
  (Bilder und Plots als Base64) angehoben oder die Anfrage verkleinert werden.
- Soll für PPTX ein eigenes Design (z. B. App-Farben, Barlow) angeboten werden? PptxGenJS hat keine
  API für das Farbschema; dafür müsste die erzeugte Datei wieder als ZIP geöffnet und
  `<a:clrScheme>` in `ppt/theme/theme1.xml` ersetzt werden.
- Sollen weitere PPTX-Zielprogramme (Keynote, LibreOffice Impress, PowerPoint für Mac und Web) und
  Formeln in Titeln und Tabellenzellen geprüft werden, bevor das Format als verlässlich gilt?
