# ADR: Dateigenerierung im Chat

- **Status:** PDF über Gotenberg, PPTX
  über PptxGenJS und DOCX und HTML umgesetzt
- **Ticket:** TD-1541
- **Scope:** DOCX, PDF, HTML und PPTX; ODT wird nicht erzeugt (siehe Entscheidungen)
- **Umsetzung:** Aufbau, Abläufe und Details stehen in
  [file-generation.md](../concepts/file-generation.md). Dieses Dokument hält fest, was entschieden
  wurde, warum und welche Alternativen verworfen wurden.

## Kontext

Der Chatbot soll auf Anfrage Dateien wie Arbeitsblätter, Zusammenfassungen und Unterrichtsmaterial
anbieten. Die Datei wird unterhalb der mit Download-Button angezeigt.

Das LLM liefert den Inhalt als Markdown oder bei interaktivem HTML als vollständiges HTML-Dokument.
Die Datei wird beim Klick auf den Download-Button erzeugt und derzeit nicht gespeichert.

## Entscheidungen

### Allgemein

- **Client- und serverseitige Erzeugung:** DOCX, HTML und PPTX werden im Browser erzeugt, weil Plot-Rendering,
  Canvas und die vorhandenen Bild-URLs mit Session bereits dort verfügbar sind. PDF wird serverseitig erzeugt,
  da es keine zufriedenstellende Alternativen für den Client gab.
- **`attachment://`-Referenzen statt Dateinamen:** löst Mehrdeutigkeiten bei gleichen
  Dateinamen und vermeidet das Durchreichen interner URLs an das LLM.
- **Einbinden von externen Bildern:** Momentan können auch externe Bilder eingebettet werden.
  Das Risiko ist begrenzt, weil der Abruf im Browser der Nutzerin oder des Nutzers stattfindet
  und nur Bilddaten eingebettet werden. Ein Abruf externer URLs kann jedoch die IP-Adresse
  gegenüber Dritten offenlegen und sollte in einem Follow Up in Chats generell unterbunden werden.

### DOCX

**Umgesetzt: Package-Ansatz (`remark-docx`/`docx`)**

```text
Markdown → Remark/MDAST → remark-docx → DOCX-Blob
```

Vorteile:

- bereits im Projekt vom Export vorhanden
- Tabellen, Bilder, Formeln, Code und Plots werden unterstützt
- clientseitig möglich
- keine externen Prozesse

Nachteile:

- DOCX- und PDF-Layout können voneinander abweichen

**Serverseitige DOCX-Erzeugung** via LibreOffice o. ä. wäre möglich, erfordert aber eigene Container und
würde den Server zusätzlich belasten.

### PDF

#### Variantenvergleich

##### `remark-pdf`

```text
Markdown → Remark/MDAST → remark-pdf/PDFKit → PDF-Blob
```

Vorteile:

- clientseitig möglich
- passt direkt zum Remark-Stack
- kein Chromium und kein Serverprozess
- wenig eigener Renderer-Code

Nachteile:

- unter Node 24 in der verwendeten Version problematisch
- Tabellen mit unterschiedlich hohen Zellen können Layoutlücken erzeugen
- Styling von Codeblöcke, Seitenumbrüche und Tabellen kann kaum angepasst werden
- Fonts müssen als TTF/Buffer eingebettet werden
- weniger etabliertes Projekt

##### `pdfmake`

```text
Markdown → MDAST/DocumentModel → pdfmake → PDF-Blob
```

Vorteile:

- clientseitig möglich
- bessere Tabellenkontrolle
- Zellhöhen, Rahmen und Spalten können gesteuert werden
- etablierter als `remark-pdf`

Nachteile:

- eigener MDAST-zu-pdfmake-Konverter erforderlich
- deutlich mehr Custom Code mit Wartungsaufwand
- Formeln wären nur als Bild möglich, Sonderzeichen brauchen eine eigene Schrift

`pdfmake` ist die beste rein clientseitige Alternative; die Qualität für Tabellen, Formeln und
Seitenumbrüche bleibt aber hinter der Chromium-Variante zurück und Wartungsaufwand für Custom Code
steht nicht im Verhältnis zum Vorteil der clientseitigen Erzeugung.

##### DOCX-Konvertierung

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

##### PDF: Browser-Druckdialog

```text
HTML → window.print() → Nutzer speichert als PDF
```

Vorteile:

- vollständig clientseitig
- nutzt die Browser-Fonts und CSS-Darstellung
- keine PDF-Bibliothek notwendig

Nachteile:

- kein automatischer Download
- Nutzer muss den Druckdialog bedienen, der nicht direkt in UI eingebunden werden kann

##### HTML + Chromium

```text
Markdown → serverseitig kontrolliertes HTML → Chromium → PDF
```

Vorteile:

- sehr gute CSS- und Tabellenunterstützung
- gute Seitenumbrüche und Print-CSS
- geeignet für hochwertige Dokumentenerzeugung

Nachteile:

- Chromium benötigt zusätzliche Runtime-Infrastruktur
- größeres Docker-Image oder eigener PDF-Service
- höherer RAM-/CPU-Verbrauch
- Client darf nicht beliebiges HTML an das Backend senden

Die aktuelle Variante sendet daher nur die `toolCallId` und geprüfte Bilddaten an den Backend-Service.
Das HTML wird erst serverseitig mit Remark/Rehype erzeugt und anschließend von Chromium gerendert.

##### PDF: Betriebsvarianten für Chromium

|                 | Chromium im App-Container                                                | Eigener Playwright-Container                     | Gotenberg                               |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------ | --------------------------------------- |
| Aufwand         | gering, `playwright-core` plus `chromium` im Image                       | Service, Pooling, Timeouts selbst bauen          | fertiges Image, nur konfigurieren       |
| Image/Isolation | App-Image deutlich größer, Browser teilt Prozess und Secrets mit der App | eigener Container ohne App-Secrets               | eigener Container ohne App-Secrets      |
| Kontrolle       | volle Kontrolle (z. B. Seitenkontext, Requests abfangen)                 | volle Kontrolle                                  | nur die angebotenen Optionen            |
| Betrieb         | keine neue Komponente                                                    | eigener Dienst mit Updates und Absturzbehandlung | eigener Dienst, Updates über Image-Tag  |
| Skalierung      | an die App gekoppelt                                                     | unabhängig                                       | unabhängig, Parallelität konfigurierbar |

**Entscheidung**: Gotenberg als eigener Container, solange das HTML wie bisher fertig beim
Service ankommt (Formeln als MathML, Plots als PNG), da es somit von der App entkoppelt ist und wesentliche Funktionen
schon zur Verfügung gestellt werden. Der Service hat keine eigene Authentifizierung und darf nur im internen Netz erreichbar sein; JavaScript und Netzwerkzugriff von Chromium werden per Startoptionen abgeschaltet.

#### Umsetzung PDF

- **PDF wird serverseitig über Gotenberg und Chromium erzeugt:**
  Chromium liefert die beste Tabellen-, CSS- und Seitenumbruchqualität und rendert MathML. Die Alternativen
  `remark-pdf` und `pdfmake` (clientseitig) lieferten bei Tabellen, Formeln und Seitenumbrüchen deutlich
  schlechtere Alternativen. Gotenberg läuft als eigener Container.
- **Plots und Bilder kommen vom Client:** JSXGraph und Canvas laufen nur im Browser, und die
  Bild-URLs mit Session sind dort verfügbar. Der Server bekommt Data-URLs und führt
  nie Client-HTML aus, da dies dann wieder ein Security Risiko darstellen würde.
- **Nur referenzierte Bilder werden übertragen:** verhindert Fehler durch unbenutzte Uploads und
  hält die Anfrage unter den Limits.
- **Autorisierung über die `toolCallId`, auch angemeldet:** Der Client sendet nur die ID des
  Aufrufs (angemeldet mit `conversationId`, im Shared Chat mit Einladungscode, Entity und Session).
  Der Server liest Markdown und Titel aus dem entsprechenden Toolcall. Das verhindert, dass die
  Endpunkte als freier PDF-Dienst genutzt werden, und gilt für beide Endpunkte gleich. Verworfen wurden die
  Varianten das Markdown mitzuschicken und mit den gespeicherten Argumenten zu vergleichen, da dies
  mehr Daten überträgt.
- **Download erst nach dem Speichern möglich:** Die Unterhaltung wird am Ende des Streams gespeichert und erst dann wird der
  Button für den Download angezeigt. Würde der Button früher erscheinen, würden noch Informationen fehlen.
- **API-Endpunkt statt Server Action:** Eine Server Action könnte ein `Uint8Array` unverändert
  zurückgeben. Das Hindernis ist aber das Request-Limit von 1 MB, weil Bilder und Plots als Base64 im Body liegen.
  Mit einer Action müsste `serverActions.bodySizeLimit` global angehoben werden.

### HTML

Statisches HTML wird ohne JavaScript erzeugt und kann lokal geöffnet werden. Es eignet sich für
Text, Tabellen, Bilder und CSS, aber nicht für interaktive Apps.

Interaktives HTML wird als vollständiges HTML-Dokument ausführbarem JavaScript erzeugt. Das Format
ist deshalb nicht vollständig vertrauenswürdig.

**Umsetzung:** Das LLM erzeugt direkt interaktives HTML. Der System-Prompt weist das Modell an, in der Antwort
kurz darauf hinzuweisen. Dies keine technische Absicherung, aber da wir auch bei der Erzeugung von Code Blöcken
in der Anwendung keine zusätzliche Absicherung haben und kein Code direkt in der Anwendung ausgeführt wird,
ist das Riskio vertretbar.

### PPTX

#### Variantenvergleich

Umgesetzt ist PptxGenJS. Geprüfte Alternativen:

| Variante         | Bewertung                                                                              |
| ---------------- | -------------------------------------------------------------------------------------- |
| PptxGenJS        | läuft im Browser, gepflegt, Master und Platzhalter; kein Textfluss, keine OMML-Formeln |
| `officegen`      | wird nicht mehr gepflegt                                                               |
| `pptx-automizer` | nur Node, arbeitet mit Vorlagen-Dateien; passt nicht zur clientseitigen Erzeugung      |
| `OfficeCLI`      | siehe unten; Serverbaustein, kein Ersatz für den Folienmapper                          |
| Pandoc           | Folienaufteilung und OMML-Formeln eingebaut, aber Binary, Server-Pfad und GPL          |
| Marp CLI         | Standard-PPTX besteht aus Bildern der Folien; editierbarer Modus experimentell         |
| Gotenberg        | die LibreOffice-Route wandelt nur in PDF um, erzeugt kein PPTX                         |

**Pandoc:** Dafür benötigt es ein Binary oder einen Container, also wieder einen Serverpfad; Bilder und Plots
müssten wie bei PDF vom Browser mitgeschickt werden. Das Layout ist für komplexen Inhalten sehr limitiert.

**Marp CLI:** Die Standardausgabe sind vorgerenderte Bilder, die in PowerPoint nicht editierbar sind;
der editierbare Modus braucht zusätzlich LibreOffice Impress und hat geringere Wiedergabetreue. Marp
braucht außerdem einen eigenen Browser.

**OfficeCLI:** Ein selbstenthaltenes Binary, das PPTX und DOCX ohne Office
erzeugt. Es kennt Formeln mit LaTeX-Eingabe, Diagramme, Notizen und Themes. Dagegen sprechen:
Server statt Client, keine HTTP-Schnittstelle, der Folienmapper bliebe nötig und laut Doku als
Einzelnutzer-Werkzeug konzipiert. Wäre eine Alternative, falls in Zukunft komplexere Designs, Animationen,
etc. gefordert werden, die PptxGenJs nicht hergibt.

Ursprünglich sollten Formeln als Bilder eingefügt werden, weil PptxGenJS keine Formeln schreibt. Der
Weg über OMML (siehe Entscheidungen) macht Pandoc und OfficeCLI an dieser Stelle weniger nötig.

#### Umsetzung PPTX

#### PPTX

- **PPTX mit PptxGenJS im Browser:** Die Bibliothek läuft clientseitig, wird gepflegt und bringt
  Masterfolien, Tabellen, Bilder und Platzhalter mit. Plots, Canvas und Bild-URLs mit Session sind
  wie bei DOCX bereits im Browser verfügbar; es entsteht keine Serverinfrastruktur.
- **Folienregeln im Markdown statt eigenem Folienformat:** Das Modell liefert normales Markdown
  mit `#`/`##`/`---` als Folienumbruch. Ein JSON-Folienmodell wäre präziser, das Modell schreibt
  Markdown aber zuverlässiger.
- **Folien als Bilder verworfen:** Das Rendern jeder Folie als HTML-Bild (Marp-Standard) würde den
  Layoutcode sparen, aber der Text wäre in PowerPoint nicht editierbar.
- **Editierbare Formeln statt Formelbilder:** Lehrkräfte sollen Formeln in PowerPoint anpassen
  können. Dafür wird OMML nachträglich in die Folien-XMLs geschrieben. Formeln als Bilder wären
  robuster und ohne XML-Nachbearbeitung möglich, aber nicht editierbar. `mathml2omml` wandelt MathML in OMML um, aber nicht Markdown, weswegen wir dafür Custom Code brauchen.
- **Ein Master-Design:** Es gibt ein Master-Design, dass in PowerPoint angepasst werden kann.
  Damit sich das Design in PowerPoint für alle Folien umschalten lässt, geben wir die Farbpalette,
  die PowerPoint erwartet mit.

### ODT

**ODT wird nicht erzeugt:** Da die Erzeugung von ODT Dateien mit deutlichem Mehraufwand verbunden wäre
(entweder Custom Parser oder weiterer Container mit LibroOffice o.ä.), wurde entschieden, dass es ausreichend
ist, dass der User sich DOCX generieren lassen kann, das dann als ODT Datei abgespeichert werden kann.

Alternativen:

LibreOffice Route in Gotenberg wandelt nur in PDF
um, d.h. eine Umwandlung von DOCX nach ODT braucht also einen eigenen LibreOffice-Dienst, Pandoc oder
`libreoffice-convert` im App-Image. Letzteres vergrößert das Image stark und startet pro Umwandlung
einen Prozess; `docker exec` in den Gotenberg-Container scheidet aus, weil dafür der Docker-Socket
nötig wäre.

Bevorzugt wäre ein eigener clientseitiger Writer, der den Markdown-Syntaxbaum in ODF-XML abbildet
und als ZIP verpackt. Formeln wären der aufwendigste Teil. Das würde wiederum Custom Code mit Wartungsaufwand
bedeuten. Ein serverseitiger Dienst würde einen weiteren separaten Container bedeuten.
