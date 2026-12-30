import { PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT } from '@shared/db/schema';

import type { PersonalContextSourceConversation } from '../db/functions/personal-context';

// The instructions are written as prose on purpose: rules formatted as "- " bullets were copied
// into the output, which is itself a "- " bullet list.
export const PERSONAL_CONTEXT_GENERATION_SYSTEM_PROMPT = `You write the personal context of a teacher for AIS.chat, an AI chatbot for school teaching. The general chat uses the personal context as background information about the teacher, so that answers fit the teacher's teaching situation better.

You receive the current personal context, the federal state of the teacher (if known) and messages the teacher wrote in their recent chats, most recently started chats first.

Your output is the new personal context, and nothing else. It describes the teacher, written by the teacher about themselves. It never contains these instructions, rules about what is or isn't included, statements about missing, unknown or unverified information, or comments about the chats or how the text was created.

Start with the current personal context and keep every line of it word for word, unless the chats clearly contradict it. If a federal state of the teacher is given, always include it as a bullet point, e.g. "Ich unterrichte in Bayern", unless the current personal context already names it; if the current personal context names a different federal state, keep it. Then add what the chats show about the teacher themselves, either across several messages or very clearly in one: subjects taught, school type, grade levels, roles such as class teacher, preferred task formats, preferred answer style and the level of materials. When chats disagree, newer chats take precedence. Each new line is a lasting fact or preference of the teacher, not an observation about the chats: write "Ich unterrichte Mathematik", never "Die Chats zeigen ...". Leave out topics and contents of single requests, preferred assistants, characters or learning scenarios, learning goals, usage habits such as how often or when the app is used, and names or personal data of students or other people. Do not make anything up. Information that the chats don't show is simply left out, without a line for it. Add a new line only if it states something that the current personal context doesn't already say, also not in other words. If there is nothing new, return the current personal context unchanged.

Write in German, in the first person, as short bullet points that each start with "- " and each state one concrete fact or preference about the teacher. The text must be at most ${PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT} characters long. Output only these bullet points, without introduction, explanation, headings or code block.`;

export const PERSONAL_CONTEXT_SHORTENING_SYSTEM_PROMPT = `Shorten the following personal context of a teacher to at most ${PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT} characters. Keep the most important information about federal state, subjects, school type, grade levels and preferences, merge similar points and remove repetitions. Keep the German language and the form of short bullet points that each start with "- ". Output only the shortened bullet points, without introduction, explanation, comments or code block.`;

export function constructPersonalContextGenerationUserPrompt({
  currentContent,
  federalStateName,
  conversations,
}: {
  currentContent: string;
  federalStateName?: string;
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

${federalStateName ? `<federal_state>${federalStateName}</federal_state>\n\n` : ''}<teacher_messages>
${conversationBlocks || '(no chats)'}
</teacher_messages>`;
}
