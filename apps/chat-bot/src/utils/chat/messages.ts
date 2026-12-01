import type { ToolErrorResult, ToolResult } from '@ais-chat/ai-core/chat/types';
import { mergeToolCallTextIntoFinalMessages } from '@shared/conversation/merge-tool-call-text';
import { ConversationMessageModel } from '@shared/db/types';
import { logError } from '@shared/logging/logging';

import { toolActivityRegistry } from '@/app/api/chat/build-tools';
import {
  parseGenericPersistedToolResult,
  parsePersistedToolResultContent,
} from '@/app/api/chat/tools/parse-persisted-tool-result';
import type { ToolActivity } from '@/app/api/chat/tools/types';
import {
  type AiActivityStep,
  type AiActivityToolName,
  isAiActivityToolName,
} from '@/types/ai-activity';
import { type ChatMessage } from '@/types/chat';

import { type AiActivityOptions, createAiActivityCollector } from './ai-activity';

type ActivitySourceMessage = Pick<
  ConversationMessageModel,
  'id' | 'role' | 'content' | 'toolCalls' | 'toolCallId'
> &
  Partial<Pick<ConversationMessageModel, 'reasoningSummary'>>;

// A tool's own `parsePersistedResult` isn't trusted to handle malformed/legacy persisted data
// defensively, so a throw here is treated like a parsed `ToolErrorResult`: the step still gets
// added, just unenriched, instead of aborting the whole reload loop.
function parsePersistedResultSafely(
  activity: ToolActivity,
  rawContent: unknown,
): ToolResult | ToolErrorResult | undefined {
  try {
    return activity.parsePersistedResult(rawContent);
  } catch (error) {
    logError('Failed to parse persisted tool result', error);
    return { error: 'Failed to parse persisted tool result' };
  }
}

/**
 * Reconstructs AI activity steps from persisted messages by replaying them through the same
 * collector used for live streaming.
 */
export function getActivitySteps(
  messages: Array<ActivitySourceMessage>,
  options?: AiActivityOptions,
): Map<string, AiActivityStep[]> {
  const activityByMessageId = new Map<string, AiActivityStep[]>();
  const toolNameByCallId = new Map<string, AiActivityToolName>();
  let collector = createAiActivityCollector(options);

  for (const message of messages) {
    if (message.role === 'assistant' && message.toolCalls?.length) {
      collector.addToolCalls(message.toolCalls);
      for (const toolCall of message.toolCalls) {
        if (isAiActivityToolName(toolCall.name)) {
          toolNameByCallId.set(toolCall.id, toolCall.name);
        }
      }
      continue;
    }

    if (message.role === 'tool' && message.toolCallId !== null) {
      const rawContent = parsePersistedToolResultContent(message.content);
      if (rawContent !== undefined) {
        const toolName = toolNameByCallId.get(message.toolCallId);
        const activity = toolName ? toolActivityRegistry[toolName] : undefined;
        const parsedResult = activity
          ? parsePersistedResultSafely(activity, rawContent)
          : parseGenericPersistedToolResult<ToolResult>(rawContent);

        if (parsedResult !== undefined) {
          collector.addToolResult(message.toolCallId, parsedResult);
        }
      }
      continue;
    }

    if (message.role === 'assistant') {
      if (message.reasoningSummary) {
        collector.addReasoningSummary(message.reasoningSummary);
      }

      if (collector.finish()) {
        activityByMessageId.set(message.id, collector.getSteps());
      }

      collector = createAiActivityCollector(options);
    }
  }

  return activityByMessageId;
}

/**
 * Converts database conversation message models to frontend message format.
 *
 * @param messages - Array of conversation messages from the database
 * @returns Array of messages compatible with the chat format
 */
export function convertMessageModelToMessage(
  messages: Array<ConversationMessageModel>,
): Array<ChatMessage> {
  const activityByMessageId = getActivitySteps(messages);

  return messages.map((message) => {
    return {
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.createdAt,
      modelName: message.modelName,
      activitySteps: activityByMessageId.get(message.id),
      toolCalls: message.toolCalls ?? undefined,
      toolCallId: message.toolCallId ?? undefined,
    };
  });
}

/**
 * Converts database messages for rendering in the chat UI. Unlike `convertMessageModelToMessage`,
 * the final assistant message of each agent loop also contains the text of the agent loop's tool-call
 * messages, matching what was streamed. Do not use this result as LLM history.
 */
export function convertMessageModelToDisplayMessages(
  messages: Array<ConversationMessageModel>,
): Array<ChatMessage> {
  return convertMessageModelToMessage(mergeToolCallTextIntoFinalMessages(messages));
}
