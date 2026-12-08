import { TokenPointsExceededError } from '@ais-chat/ai-core/errors';
import * as Sentry from '@sentry/nextjs';
import { BusinessError } from '@shared/error/business-error';
import { logError } from '@shared/logging';
import { z } from 'zod';

import { sendChatMessage } from '@/app/api/chat/chat-service';
import { requireAuth } from '@/auth/requireAuth';
import { userHasCompletedTraining } from '@/auth/utils';
import { STREAM_CHAT_MESSAGE_ROUTE_NAME } from '@/server-action-names';
import { CHAT_MESSAGE_ID_HEADER, encodeChatStreamFrame } from '@/utils/chat-stream-transport';
import { serializeStreamError } from '@/utils/streaming';
import { checkProductAccess } from '@/utils/vidis/access';

const requestSchema = z
  .object({
    conversationId: z.uuid(),
    message: z.object({ id: z.uuid(), role: z.literal('user'), content: z.string() }),
    modelId: z.uuid(),
    fileIds: z.array(z.string()).optional(),
  })
  .strict();

export async function POST(request: Request) {
  return Sentry.withServerActionInstrumentation(STREAM_CHAT_MESSAGE_ROUTE_NAME, () =>
    handleStreamChatMessage(request),
  );
}

async function handleStreamChatMessage(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') {
    return Response.json({ error: { name: 'Error', message: 'Expected JSON' } }, { status: 415 });
  }

  let input: z.infer<typeof requestSchema>;
  try {
    input = requestSchema.parse(await request.json());
  } catch (error) {
    const safeError = serializeStreamError(
      error instanceof Error ? error : new Error('Invalid request'),
    );
    return Response.json({ error: { ...safeError, statusCode: 400 } }, { status: 400 });
  }
  const [{ user, federalState }, hasCompletedTraining] = await Promise.all([
    requireAuth(),
    userHasCompletedTraining(),
  ]);
  const userAndContext = { ...user, federalState };
  const access = checkProductAccess({ ...userAndContext, hasCompletedTraining });
  if (!access.hasAccess) {
    const safeError = serializeStreamError(new Error(access.errorType));
    return Response.json({ error: { ...safeError, statusCode: 403 } }, { status: 403 });
  }

  try {
    const { message, ...parameters } = input;
    const result = await sendChatMessage({
      ...parameters,
      messages: [message],
      user: userAndContext,
      requestSignal: request.signal,
    });
    const reader = result.stream.getReader();
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
          } else {
            controller.enqueue(encoder.encode(encodeChatStreamFrame(value)));
          }
        } catch (error) {
          controller.error(error);
        }
      },
      cancel(reason) {
        return reader.cancel(reason);
      },
    });
    return new Response(body, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        [CHAT_MESSAGE_ID_HEADER]: result.messageId,
      },
    });
  } catch (error) {
    const safeError = serializeStreamError(
      error instanceof Error ? error : new Error('Unknown error'),
    );
    const status =
      error instanceof BusinessError
        ? error.statusCode
        : error instanceof TokenPointsExceededError
          ? 429
          : 500;
    if (!(error instanceof BusinessError) && !(error instanceof TokenPointsExceededError)) {
      logError('An unexpected error occurred during chat stream request.', error);
    }
    return Response.json({ error: safeError }, { status });
  }
}
