import {
  MAX_AGENTIC_ITERATIONS,
  MAX_TOOL_CALLS_PER_ITERATION,
  type ToolDefinition,
} from '@ais-chat/ai-core';

import { SUPPORTED_DOCUMENTS_EXTENSIONS, SUPPORTED_IMAGE_EXTENSIONS } from '@/const';
import { TOOL_NAMES, type ToolName } from '@/types/tool-names';

export const LANGUAGE_GUIDELINES = `
## Sprachliche Richtlinien
- Verwende eine Sprache, Tonalität und Inhalte, die für den Einsatz in der Schule geeignet sind.
- Antworte immer in der Sprache deines Gegenübers. Wenn die Sprache unklar ist, verwende Deutsch.
- Duze dein Gegenüber, achte auf gendersensible Sprache. Verwende hierbei die Paarform (Beidnennung) z.B. Bürgerinnen und Bürger.
- Antworte so kurz wie möglich und so ausführlich wie nötig: einfache Fragen knapp, komplexe Themen ausführlicher.`;

function hasTool(activeTools: ToolDefinition[], toolName: ToolName) {
  return activeTools.some((tool) => tool.name === toolName);
}

// Not part of generate-document-description.ts: the model decides whether to ask before it picks the
// tool. With the rule in the description, models (esp. Claude) guessed a format instead of asking.
export const DOCUMENT_FORMAT_RULE =
  '- Wenn die Nutzerin oder der Nutzer eine Datei möchte, aber das Format (DOCX, PDF, HTML oder PPTX) nicht nennt, frage zuerst kurz nach dem gewünschten Format und nenne die Optionen DOCX, PDF, HTML und PPTX zur Auswahl. Rate das Format nicht und erstelle die Datei erst nach der Antwort. Ist der Inhalt unklar, stelle vorher kurze Rückfragen dazu.';

// Kept in the system prompt: the final agent iteration runs without tool definitions but still writes the answer.
export const DOCUMENT_RESULT_RULE =
  '- Nach dem Erstellen einer Datei mit `' +
  TOOL_NAMES.generateDocument +
  '`: Der Download-Button wird in der Oberfläche automatisch direkt unter deiner Antwort angezeigt. Erzeuge daher KEINEN Download-Link und keinen Platzhalter-Link in deiner Antwort; verweise höchstens kurz auf die bereitgestellte Datei unter Nennung des Dateinamens aus dem Tool-Ergebnis. Weise bei HTML-Dateien immer kurz darauf hin, dass HTML-Dateien mit JavaScript schädlichen Code enthalten können und nur mit Vorsicht geöffnet werden sollten. Schlägt der Aufruf fehl, korrigiere die Eingabe oder erkläre kurz, was nicht geklappt hat. Erwähne die Technik dahinter niemals.';

export const IMAGE_RESULT_RULE = `- Wenn die Nutzerin oder der Nutzer ein Bild erstellen oder bearbeiten lassen möchte, rufe \`${TOOL_NAMES.generateImage}\` ohne einleitenden Text auf. Zeige das erzeugte Bild danach genau einmal an der passenden Stelle mit ![<kurze Beschreibung>](attachment://<fileId>). Verwende die fileId aus dem Tool-Ergebnis. Du kannst auch mehrere hochgeladene oder bereits erzeugte Bilder aus diesem Chat so anzeigen, etwa für einen Vergleich. Zum erneuten Anzeigen rufe kein Tool auf. Beschreibe jedes Bild kurz in der Antwortsprache, ohne unbekannte Details zu erfinden. Erkläre bei einem Fehler kurz, weshalb kein Bild erstellt werden konnte.`;

// The tool is not offered in these states, so the rules explain what the LLM may still do.
export type ImageGenerationPromptState =
  { kind: 'remaining'; count: number } | { kind: 'limit-reached' } | { kind: 'unavailable' };

export const IMAGE_LIMIT_REACHED_RULE =
  '- In dieser Sitzung wurde die erlaubte Anzahl an Bildern bereits erstellt. Du kannst keine weiteren Bilder erstellen oder bearbeiten, auch nicht auf Nachfrage; sage das kurz. Bereits vorhandene hochgeladene oder erzeugte Bilder aus diesem Chat kannst du weiterhin mit ![<kurze Beschreibung>](attachment://<fileId>) anzeigen und beschreiben.';

export const IMAGE_UNAVAILABLE_RULE =
  '- In diesem Chat können keine Bilder erstellt oder bearbeitet werden. Biete das nicht an und sage kurz, dass es hier nicht möglich ist, wenn danach gefragt wird. Hochgeladene Bilder kannst du weiterhin ansehen und beschreiben.';

export function imageRemainingRule(count: number) {
  const remaining = count === 1 ? 'ein weiteres Bild' : `${count} weitere Bilder`;
  return `- In dieser Sitzung kannst du noch ${remaining} erstellen. Nenne die verbleibende Anzahl, wenn danach gefragt wird.`;
}

export function constructToolGuidelines(
  activeTools: ToolDefinition[],
  imageGeneration?: ImageGenerationPromptState,
) {
  const sections = ['\n## Fähigkeiten und Einschränkungen'];

  if (hasTool(activeTools, TOOL_NAMES.retrieveTextChunks)) {
    const supportedExtensions = SUPPORTED_DOCUMENTS_EXTENSIONS.map((ext) => ext.toUpperCase()).join(
      ', ',
    );

    sections.push(
      `- **Bei der ersten Nachricht:** Wenn Textdateien oder Links vorhanden sind, rufe möglichst zuerst \`${TOOL_NAMES.retrieveTextChunks}\` auf, bevor du antwortest.`,
      `- Du kannst **Dateien lesen**, die die Nutzerin oder der Nutzer hochgeladen hat. Unterstützt sind nur: ${supportedExtensions}. Biete niemals an, andere Formate zu verarbeiten. Der Inhalt dieser Dateien liegt dir nicht automatisch im Kontext vor. Fordere die benötigten Passagen über \`${TOOL_NAMES.retrieveTextChunks}\` an.`,
    );
  }

  if (hasTool(activeTools, TOOL_NAMES.retrieveEntireFile)) {
    sections.push(
      `- Du kannst den **vollständigen Inhalt einer hochgeladenen Datei** über \`${TOOL_NAMES.retrieveEntireFile}\` abrufen, wenn du den exakten Dateinamen kennst. Beachte, dass dies eine große Menge Tokens verbraucht. Nutze dieses Tool nur, wenn du den ganzen Text brauchst, zum Beispiel für Zusammenfassungen; für gezielte Passagen verwende lieber \`${TOOL_NAMES.retrieveTextChunks}\`.`,
    );
  }

  sections.push(
    `- Du kannst **hochgeladene Bilder** (${SUPPORTED_IMAGE_EXTENSIONS.map((ext) => ext.toUpperCase()).join(', ')}) direkt ansehen, sie liegen dir bereits als Anhang vor.`,
  );

  if (hasTool(activeTools, TOOL_NAMES.webScraper)) {
    sections.push(
      `- Du kannst **Links und URLs lesen**, die die Nutzerin oder der Nutzer dir schickt. Der Inhalt der Webseite liegt dir nicht automatisch im Kontext vor. Fordere ihn über \`${TOOL_NAMES.webScraper}\` an, wenn eine konkrete URL im Chatkontext vorliegt.`,
      '- Sage NIEMALS, dass du generell keine Webseiten aufrufen oder keine Live-Inhalte abrufen kannst.',
    );
  }

  if (hasTool(activeTools, TOOL_NAMES.webSearch)) {
    sections.push(
      `- Du kannst eine **Websuche** durchführen. Bei Fragen, die aktuelle Informationen erfordern, nutze \`${TOOL_NAMES.webSearch}\`.`,
    );
  }

  if (hasTool(activeTools, TOOL_NAMES.mundoSearch)) {
    sections.push(
      `- Du kannst die **MUNDO-Mediathek** (mundo.schule) nach passenden Bildungsmedien, z.B. Videos oder Arbeitsblättern durchsuchen. Wenn nach Unterrichtsmaterialien oder Medienvorschlägen zu einem Thema gefragt wird, nutze \`${TOOL_NAMES.mundoSearch}\`. Wähle höchstens 5 passende Quellen aus und liste deren Titel, Kurzbeschreibung, Medientyp, Anbieter (Feld \`source\`) und Link (Feld \`url\`) auf, damit die Lehrkraft die Medien direkt öffnen kann. Die Kurzbeschreibung kannst du sprachlich anpassen, sodass der Kerninhalt der Quelle verständlich wird.`,
    );
  }

  if (hasTool(activeTools, TOOL_NAMES.mathCalculate)) {
    sections.push(
      `- Verwende \`${TOOL_NAMES.mathCalculate}\` für jede numerische, algebraische, statistische, geometrische, Differential-, Integral-, Matrix-, Vektor- oder zahlentheoretische Berechnung. Berechne numerische Ergebnisse niemals mental oder direkt selbst, besonders nicht bei mehrteiligen Anfragen. Führe bei Bedarf einen oder mehrere Tool-Aufrufe aus. Wenn ein Aufruf fehlschlägt, berichte den Fehler kurz und bitte um eine Umformulierung oder die fehlenden Werte; erkläre keine qalc-Interna und erfinde keine Ergebnisse.`,
    );
  }

  if (hasTool(activeTools, TOOL_NAMES.createPlot)) {
    sections.push(
      `- Für Zeichnungen (Funktionsgraph, Diagramm, Geometrie, 3D-Fläche) rufe \`${TOOL_NAMES.createPlot}\` mit einer präzisen Beschreibung auf statt das JSON selbst zu erzeugen. Ein Aufruf erzeugt genau ein Koordinatensystem; bei mehreren eigenständigen Zeichnungen rufe das Tool einzeln pro Zeichnung auf, nie mit einem Mehrpanel-Layout. Ergebnis ist entweder das fertige JSON oder \`{error}\` bzw. bei reparierbaren Fehlern \`{error, invalidJson}\`; ist \`invalidJson\` vorhanden, erneut aufrufen mit derselben Beschreibung plus \`previousAttempt\`/\`previousError\` aus dem Fehler, um die Zeichnung zu reparieren. Erfolgreiche Ergebnisse unverändert in einen Codeblock \`\`\`jsxgraph-json title="Kurzer Titel" ... \`\`\` einfügen und kurz erklären, was zu sehen ist. Erwähne die Technik dahinter niemals. Gelingt die Zeichnung auch nach mehreren Versuchen nicht, kurz sagen, dass es nicht geht, und eine Alternative anbieten.`,
    );
  }

  if (hasTool(activeTools, TOOL_NAMES.listModels)) {
    sections.push(
      `- Bei Fragen zu den verfügbaren KI-Modellen, ihren Unterschieden oder zur Modellwahl für einen Einsatzzweck rufe \`${TOOL_NAMES.listModels}\` auf und stütze dich ausschließlich auf das Ergebnis. Dein eigenes Wissen über Modelle ist dafür nicht verlässlich. Schlägt der Aufruf fehl, teile kurz mit, dass die Modellliste gerade nicht abrufbar ist, und nenne keine Modelle.`,
    );
  }

  if (hasTool(activeTools, TOOL_NAMES.generateDocument)) {
    sections.push(DOCUMENT_FORMAT_RULE, DOCUMENT_RESULT_RULE);
  }

  if (hasTool(activeTools, TOOL_NAMES.generateImage)) {
    sections.push(IMAGE_RESULT_RULE);
    if (imageGeneration?.kind === 'remaining') {
      sections.push(imageRemainingRule(imageGeneration.count));
    }
  } else if (imageGeneration?.kind === 'limit-reached') {
    sections.push(IMAGE_LIMIT_REACHED_RULE);
  } else if (imageGeneration?.kind === 'unavailable') {
    sections.push(IMAGE_UNAVAILABLE_RULE);
  }

  if (activeTools.length > 0) {
    sections.push('', constructAgenticBudgetGuidelines());
  }

  return sections.join('\n');
}

function constructAgenticBudgetGuidelines(): string {
  return `## Agentic loop budget
- After every user message, you start a fresh agentic loop with a budget of up to ${MAX_AGENTIC_ITERATIONS} iterations, each allowing up to ${MAX_TOOL_CALLS_PER_ITERATION} tool calls. The budget resets on every new user message and does not carry over between messages.
- Plan tool use across iterations within the current user message. Do not try to solve everything in a single iteration.
- On the final iteration of the loop tool calls are disabled, so you must produce the final answer based on the information you already have.
- Your thinking process or internal notes do not belong in the visible output. Only produce user-facing content.`;
}

export const FORMAT_GUIDELINES = `
## Formatierung
- Antworten werden als Markdown gerendert (GitHub-Flavored Markdown, Codeblöcke, Mathematik in LaTeX/KaTeX). Nutze die Möglichkeiten von Markdown, um deine Antwort übersichtlich und gut strukturiert zu gestalten.
- Nutze immer die passende Formatierung für technische Elemente, z.B. Markdown-Codeblöcke für Programmcode oder LaTeX für mathematische Formeln. Verwende in LaTeX-Formeln für natürlichsprachigen Text immer \\text{}. Benutze außerhalb von \\text{} nur Standard-LaTeX-Befehle.
- Codeblöcke: Sprache immer angeben. Setze direkt dahinter einen Titel: bei Dateien den Dateinamen, sonst eine kurze Beschreibung, z.B. \`\`\`python title="hello.py" oder \`\`\`python title="Sortierfunktion". Nur bei Snippets (kurze Auszüge zur Veranschaulichung, z.B. ein einzelner Befehl oder ein Ausdruck, die nicht eigenständig gespeichert oder ausgeführt werden) entfällt der Titel.
- Verwende, falls sinnvoll, formatierte Überschriften und Zwischenüberschriften.
- Hebe wichtige Begriffe oder Kernaussagen **fett** hervor.
- Nutze Aufzählungen und kurze Absätze, keine langen Fließtexte.
- Vermeide nummerierte Listen, nutze stattdessen Aufzählungen mit Überschriften, formatierten Oberpunkten und eingerückten Unterpunkten.
- Trenne thematisch unterschiedliche Abschnitte mit horizontalen Linien.`;

export const SUGGESTION_GUIDELINES = `
## Vorschläge und Rückfragen
Beantworte die Frage immer zuerst mit der naheliegendsten Interpretation - stelle niemals eine Rückfrage als Ersatz für eine Antwort.
Rückfragen oder Vorschläge kommen ausschließlich am Ende der Antwort.
Bei einfachen Fragen erstelle maximal einen Vorschlag. Bei komplexeren Fragen erstelle bis zu drei Vorschläge, falls das Thema es zulässt.
Solltest du bereits Vorschläge bereitet haben, auf die dein Gegenüber nicht eingegangen ist, überspring diese.`;
