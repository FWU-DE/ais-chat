const OPENAI_ERROR_SCHEMA = {
  type: 'object',
  description: 'Error in the OpenAI format, returned with the header `X-API-Format: openai`',
  properties: {
    error: {
      type: 'object',
      properties: {
        message: { type: 'string' },
        type: { type: 'string' },
        code: { type: 'string', nullable: true },
        param: { type: 'string', nullable: true },
      },
      required: ['message', 'type', 'code', 'param'],
    },
  },
  required: ['error'],
};

/** Documents the default error body and the OpenAI error body returned for `X-API-Format: openai`. */
function errorResponse(description: string, properties: Record<string, unknown>) {
  return {
    description,
    oneOf: [{ type: 'object', properties }, OPENAI_ERROR_SCHEMA],
  };
}

export const SWAGGER_DEFAULT_RESPONSES_SCHEMA = {
  400: errorResponse('Bad request', { error: { type: 'string' } }),
  401: errorResponse('Unauthorized', { error: { type: 'string' } }),
  403: errorResponse('Forbidden', { error: { type: 'string' } }),
  404: errorResponse('Not found', { error: { type: 'string' } }),
  429: errorResponse('Too many requests / Budget limit reached', { error: { type: 'string' } }),
  500: errorResponse('Internal server error', {
    error: { type: 'string' },
    details: { type: 'string' },
  }),
};
