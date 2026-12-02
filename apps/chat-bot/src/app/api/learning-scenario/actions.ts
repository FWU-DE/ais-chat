'use server';
import { SharedChatExpiredError } from '@ais-chat/ai-core/errors';
import { runServerAction } from '@shared/actions/run-server-action';

import { requireValidInviteCode } from '@/auth/requireValidInviteCode';
import { SEND_LEARNING_SCENARIO_MESSAGE_ACTION_NAME } from '@/server-action-names';
import { ChatMessage } from '@/types/chat';

import { sendLearningScenarioMessage } from './learning-scenario-chat-service';

export type { ChatMessage, SendMessageResult } from '@/types/chat';

export async function sendLearningScenarioMessageAction({
  learningScenarioId,
  inviteCode,
  userMessage,
  fileIds,
  sharedSessionId,
}: {
  learningScenarioId: string;
  inviteCode: string;
  userMessage: ChatMessage;
  fileIds?: string[];
  sharedSessionId?: string;
}) {
  return runServerAction(SEND_LEARNING_SCENARIO_MESSAGE_ACTION_NAME, async () => {
    try {
      await requireValidInviteCode(inviteCode);
    } catch {
      throw new SharedChatExpiredError();
    }

    return sendLearningScenarioMessage({
      learningScenarioId,
      inviteCode,
      userMessage,
      fileIds,
      sharedSessionId,
    });
  })();
}
