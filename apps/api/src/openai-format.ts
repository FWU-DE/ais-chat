import type { FastifyInstance, FastifyRequest } from 'fastify';

/**
 * Request header that switches responses to the exact OpenAI format, e.g. for OpenAI SDKs.
 * Without it, the API keeps its existing response format, so current clients are not affected.
 */
export const API_FORMAT_HEADER = 'x-api-format';

export function usesOpenAIFormat(request: FastifyRequest): boolean {
  const value = request.headers[API_FORMAT_HEADER];
  return typeof value === 'string' && value.trim().toLowerCase() === 'openai';
}

export type OpenAIErrorBody = {
  error: { message: string; type: string; code: string | null; param: null };
};

// Must match the messages in ai-core-adapter/errors.ts, which distinguish the two 429 causes
const QUOTA_EXCEEDED_MESSAGE = 'You have reached the price limit';

/**
 * Converts an error body of this API (`{ error, details }`, or Fastify's own
 * `{ statusCode, error, message }`) to the OpenAI error format.
 */
export function toOpenAIError(statusCode: number, body: unknown): OpenAIErrorBody {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const error = typeof record.error === 'string' ? record.error : undefined;
  const details = typeof record.details === 'string' ? record.details : undefined;
  const fastifyMessage = typeof record.message === 'string' ? record.message : undefined;
  const message =
    fastifyMessage ??
    (error && details ? `${error}: ${details}` : (error ?? details ?? 'An error occurred'));

  return { error: { message, ...getOpenAIErrorType(statusCode, error), param: null } };
}

function getOpenAIErrorType(
  statusCode: number,
  error: string | undefined,
): { type: string; code: string | null } {
  switch (statusCode) {
    case 401:
      return { type: 'authentication_error', code: 'invalid_api_key' };
    case 403:
      return { type: 'permission_error', code: null };
    case 404:
      return { type: 'not_found_error', code: null };
    case 429:
      return error === QUOTA_EXCEEDED_MESSAGE
        ? { type: 'insufficient_quota', code: 'insufficient_quota' }
        : { type: 'rate_limit_error', code: 'rate_limit_exceeded' };
    default:
      return statusCode >= 500
        ? { type: 'server_error', code: null }
        : { type: 'invalid_request_error', code: null };
  }
}

/** Rewrites all JSON error responses to the OpenAI format for requests that ask for it. */
export function registerOpenAIErrorFormat(app: FastifyInstance) {
  app.addHook('onSend', async (request, reply, payload) => {
    if (reply.statusCode < 400 || typeof payload !== 'string' || !usesOpenAIFormat(request)) {
      return payload;
    }

    let body: unknown;
    try {
      body = JSON.parse(payload);
    } catch {
      return payload;
    }
    if (
      body &&
      typeof body === 'object' &&
      typeof (body as { error?: unknown }).error === 'object'
    ) {
      return payload;
    }

    reply.header('content-type', 'application/json; charset=utf-8');
    return JSON.stringify(toOpenAIError(reply.statusCode, body));
  });
}
