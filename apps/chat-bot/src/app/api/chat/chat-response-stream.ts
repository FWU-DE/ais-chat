import { type Message, type ModelUsage, runAgentLoop, type TokenUsage } from '@ais-chat/ai-core';
import {
  getDocumentAttachmentReference,
  getReferencedImageSources,
} from '@shared/document-generation/document-images';
import { logError } from '@shared/logging';
import { createMarkdownProcessor } from '@shared/markdown';

import type { SendMessageResult } from '@/types/chat';
import { TOOL_NAMES } from '@/types/tool-names';
import { createTextStream } from '@/utils/streaming';

import { createAiActivityStream } from './ai-activity-stream';

const markdown = createMarkdownProcessor();

export type ChatUsage = {
  usage: TokenUsage;
  priceInCents: number;
  modelUsages: ModelUsage[];
};

export type ChatReply = {
  assistantMessageId: string;
  agentLoopMessages: Message[];
  reasoningSummary?: string;
  generatedImageId?: string;
  failed?: boolean;
};

type ChatResponseOptions = Pick<
  Parameters<typeof runAgentLoop>[0],
  'modelSelection' | 'apiKeyId' | 'messages' | 'toolRegistry' | 'agentName'
> & {
  shared: boolean;
  persistResponse: (reply: ChatReply) => Promise<void>;
  persistUsage: (usage: ChatUsage) => Promise<void>;
};

export function streamChatResponse({
  shared,
  persistResponse,
  persistUsage,
  ...agent
}: ChatResponseOptions): SendMessageResult {
  const assistantMessageId = crypto.randomUUID();
  const response = createTextStream();
  const activity = createAiActivityStream(response.update, { hideSensitiveDetails: shared });
  let generatedImageId: string | undefined;
  let textAfterImage = '';

  function getReplyMessages(messages?: Message[]): Message[] {
    const reply: Message[] = messages?.length
      ? messages
      : [{ role: 'assistant', content: textAfterImage }];
    if (!generatedImageId) return reply;

    // Leave completed answers as written. Recover a billed image if the follow-up was interrupted or empty.
    const text = reply.at(-1)?.content ?? '';
    if (messages && !response.signal.aborted && text.trim()) return reply;

    // An earlier tool iteration may already have shown this image.
    const reference = getDocumentAttachmentReference(generatedImageId);
    if (getReferencedImageSources(markdown.parse(textAfterImage)).has(reference)) return reply;

    const fallback = `${text ? '\n\n' : ''}![](${reference})`;
    response.update(fallback);
    return reply.with(-1, { role: 'assistant', content: text + fallback });
  }

  async function saveReply(messages?: Message[]) {
    const failed = messages === undefined;
    if (!failed) activity.finish();

    // Shared chats retry interrupted turns on reload. Keep a finished image so
    // a later text failure cannot cause the same image request to be billed again.
    if (failed && shared && !generatedImageId) return;
    await persistResponse({
      assistantMessageId,
      agentLoopMessages: getReplyMessages(messages),
      reasoningSummary: activity.getReasoningSummary(),
      generatedImageId,
      failed,
    });
  }

  runAgentLoop({
    ...agent,
    abortSignal: response.signal,
    onTextChunk(text) {
      // On a provider error the agent passes usage but no message history.
      if (generatedImageId) textAfterImage += text;
      response.update(text);
    },
    onReasoningSummary: activity.onReasoningSummary,
    onToolCalls: activity.onToolCalls,
    onToolResult(event) {
      // Capture the file independently of which activity details the viewer can see.
      const { name, result } = event;
      if (
        name === TOOL_NAMES.generateImage &&
        'fileId' in result &&
        typeof result.fileId === 'string'
      ) {
        generatedImageId = result.fileId;
      }
      activity.onToolResult(event);
    },
    async onComplete(result) {
      try {
        // Usage is already billed, even if saving or linking the reply fails.
        await saveReply(result.agentLoopMessages).finally(() => persistUsage(result));
        response.done();
      } catch (error) {
        logError('Error saving chat reply or usage', error);
        response.error(error instanceof Error ? error : new Error('Unknown error'));
      }
    },
    async onError(error, billedUsage) {
      try {
        await saveReply().finally(() => persistUsage(billedUsage));
      } catch (persistenceError) {
        logError('Error saving interrupted chat reply or usage', persistenceError);
      } finally {
        response.error(error);
      }
    },
  });
  return { stream: response.stream, messageId: assistantMessageId };
}
