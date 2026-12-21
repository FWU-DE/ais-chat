import { PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT } from '@shared/db/schema';

import type { PersonalContextSourceConversation } from '../db/functions/personal-context';

export const PERSONAL_CONTEXT_GENERATION_SYSTEM_PROMPT = `You write the personal context of a teacher for AIS.chat, an AI chatbot for school teaching. The general chat uses the personal context as background information, so that answers fit the teacher's teaching situation better.

You receive the current personal context and messages the teacher wrote in their recent chats (most recently started chats first).

Rules:
- Keep all information from the current personal context. Change or remove an item only if the chats clearly contradict it.
- Only add information about the teacher themselves that follows from several messages or very clearly from one: subjects taught, school type, federal state, grade levels, roles such as class teacher, preferred task formats, preferred answer style, level of materials.
- Newer chats take precedence over older ones.
- Do not add one-off topics or the content of single requests.
- Do not add preferred assistants, characters or learning scenarios, no learning goals, and no usage information such as how often or at what times the app is used.
- Do not add names or personal data of students or other people.
- Do not make anything up. If there is nothing new, return the current personal context unchanged.
- Only write bullet points with concrete information. Do not write bullet points for missing or unclear information, no placeholders such as "not specified", and no headings such as "Subjects:" without content.
- Do not comment on the chats and do not explain what you kept or left out.
- Write in German, in the first person of the teacher, as short bullet points, each starting with "- ".
- The text must be at most ${PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT} characters long.
- Output only the personal context, without introduction, explanation or code block.`;

export const PERSONAL_CONTEXT_SHORTENING_SYSTEM_PROMPT = `Shorten the following personal context of a teacher to at most ${PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT} characters. Keep the most important information about subjects, school type, grade levels and preferences. Merge similar points and remove repetitions. Keep the German language and the bullet point form, each bullet starting with "- ". Output only the shortened text, without introduction, explanation or code block.`;

export function constructPersonalContextGenerationUserPrompt({
  currentContent,
  conversations,
}: {
  currentContent: string;
  conversations: PersonalContextSourceConversation[];
}) {
  const conversationBlocks = conversations
    .map(
      (conversation, index) =>
        `<chat number="${index + 1}" started="${conversation.createdAt.toISOString().slice(0, 10)}">\n${conversation.userMessages.map((message) => `<message>${message}</message>`).join('\n')}\n</chat>`,
    )
    .join('\n');

  return `<current_personal_context>
${currentContent.trim() || '(empty)'}
</current_personal_context>

<teacher_messages>
${conversationBlocks || '(no chats)'}
</teacher_messages>`;
}
