import {
  AiGenerationError,
  ApiKeyQuotaExceededError,
  ApiKeyUnusableError,
  InvalidModelError,
  InvalidSpeechVoiceError,
  ProviderBadRequestError,
  ProviderConfigurationError,
  ProviderRateLimitExceededError,
  ResponsibleAIError,
} from '@ais-chat/ai-core/errors';
import type { FastifyReply } from 'fastify';

/** Also used to tell the budget limit apart from provider rate limits in the OpenAI error format. */
export const QUOTA_EXCEEDED_MESSAGE = 'You have reached the price limit';

/**
 * Maps ai-core errors to appropriate HTTP responses.
 * Returns true if the error was handled, false otherwise.
 */
export function handleAiCoreError(reply: FastifyReply, error: unknown): boolean {
  if (InvalidModelError.is(error)) {
    reply.status(404).send({
      error: error.message,
    });
    return true;
  }

  if (InvalidSpeechVoiceError.is(error)) {
    reply.status(400).send({ error: error.message });
    return true;
  }

  if (ApiKeyUnusableError.is(error)) {
    reply.status(403).send({ error: error.message });
    return true;
  }

  if (ApiKeyQuotaExceededError.is(error)) {
    reply.status(429).send({
      error: QUOTA_EXCEEDED_MESSAGE,
    });
    return true;
  }

  if (ProviderRateLimitExceededError.is(error)) {
    reply.status(429).send({
      error: 'The provider is currently rate limited. Please try again later.',
    });
    return true;
  }

  if (ResponsibleAIError.is(error)) {
    reply.status(400).send({
      error: 'Die Anfrage wurde wegen unangemessener Inhalte automatisch blockiert.',
    });
    return true;
  }

  if (ProviderBadRequestError.is(error)) {
    reply.status(400).send({
      error: 'The provider rejected the request',
      details: error.message,
    });
    return true;
  }

  if (ProviderConfigurationError.is(error)) {
    reply.log.error(error, 'Provider configuration error');
    reply.status(500).send({
      error: 'Provider configuration error',
      details: error.message,
    });
    return true;
  }

  if (AiGenerationError.is(error)) {
    reply.log.error(error, 'AI generation error');
    reply.status(500).send({
      error: 'An error occurred',
      details: error.message,
    });
    return true;
  }

  return false;
}
