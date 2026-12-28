import { SWAGGER_DEFAULT_RESPONSES_SCHEMA } from '@/swagger/const';

// NOTE: This schema is for documentation purposes only
// Actual validation is handled by Zod schemas in the route handlers
export const completionRequestSchemaSwagger = {
  response: {
    200: {
      type: 'object',
      description: 'Default response',
      properties: {
        id: { type: 'string' },
        object: { type: 'string', default: 'chat.completion' },
        created: { type: 'number' },
        model: { type: 'string' },
        choices: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              index: { type: 'number' },
              message: {
                type: 'object',
                properties: {
                  role: {
                    type: 'string',
                    enum: ['system', 'user', 'assistant', 'developer'],
                  },
                  content: { type: 'string', nullable: true },
                  tool_calls: {
                    type: 'array',
                    description:
                      'Tool calls requested by the model; execute them and send the results back as tool messages',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        type: { type: 'string', enum: ['function'] },
                        function: {
                          type: 'object',
                          properties: {
                            name: { type: 'string' },
                            arguments: { type: 'string', description: 'JSON-encoded arguments' },
                          },
                        },
                      },
                    },
                  },
                },
                // required: ["role", "content"],
              },
              finish_reason: {
                type: 'string',
                enum: ['stop', 'length', 'tool_calls', 'content_filter'],
                description: '`length` if the answer was cut off at max_tokens',
              },
            },
            // required: ["index", "message", "finish_reason"],
          },
        },
        usage: {
          type: 'object',
          properties: {
            prompt_tokens: { type: 'number' },
            completion_tokens: { type: 'number' },
            total_tokens: { type: 'number' },
          },
          // required: ["prompt_tokens", "completion_tokens", "total_tokens"],
        },
      },
      // required: ["id", "object", "created", "model", "choices"],
    },
    ...SWAGGER_DEFAULT_RESPONSES_SCHEMA,
  },
  body: {
    type: 'object',
    properties: {
      model: { type: 'string' },
      messages: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            role: {
              type: 'string',
              enum: ['system', 'user', 'assistant', 'developer', 'tool'],
            },
            content: {
              nullable: true,
              description: 'May be null for assistant messages that only contain tool calls',
              oneOf: [
                {
                  type: 'string',
                  description: 'Text content (legacy format)',
                },
                {
                  type: 'array',
                  description: 'Array of content parts (supports text and images)',
                  items: {
                    oneOf: [
                      {
                        type: 'object',
                        properties: {
                          type: { type: 'string', enum: ['text'] },
                          text: { type: 'string' },
                        },
                        required: ['type', 'text'],
                        description: 'Text content part',
                      },
                      {
                        type: 'object',
                        properties: {
                          type: { type: 'string', enum: ['image_url'] },
                          image_url: {
                            type: 'object',
                            properties: {
                              url: {
                                type: 'string',
                                description:
                                  'URL of the image or base64 encoded image data (data:image/jpeg;base64,...)',
                              },
                              detail: {
                                type: 'string',
                                enum: ['auto', 'low', 'high'],
                                description: 'Image detail level for processing',
                              },
                            },
                            required: ['url'],
                          },
                        },
                        required: ['type', 'image_url'],
                        description: 'Image content part',
                      },
                    ],
                  },
                },
              ],
            },
            tool_calls: {
              type: 'array',
              description: 'Tool calls of a previous assistant message (role assistant only)',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string', enum: ['function'] },
                  function: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      arguments: { type: 'string' },
                    },
                    required: ['name', 'arguments'],
                  },
                },
                required: ['id', 'type', 'function'],
              },
            },
            tool_call_id: {
              type: 'string',
              description: 'ID of the tool call this message answers (role tool only)',
            },
          },
          required: ['role'],
        },
      },
      max_tokens: { type: 'number', nullable: true },
      max_completion_tokens: {
        type: 'number',
        nullable: true,
        description:
          'Replaces max_tokens in current OpenAI clients; takes precedence if both are set',
      },
      temperature: {
        type: 'number',
        default: 1,
        description: 'Ignored for reasoning models, which do not support sampling parameters',
      },
      top_p: {
        type: 'number',
        nullable: true,
        description: 'Ignored for reasoning models, which do not support sampling parameters',
      },
      stream: { type: 'boolean' },
      stream_options: {
        type: 'object',
        nullable: true,
        properties: {
          include_usage: {
            type: 'boolean',
            description:
              'Sends an additional last chunk with an empty choices array and the token usage',
          },
        },
      },
      tools: {
        type: 'array',
        description:
          'Function tools the model may call. The API does not execute them: the response contains tool_calls that the client executes and answers with tool messages.',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['function'] },
            function: {
              type: 'object',
              properties: {
                name: { type: 'string', pattern: '^[a-zA-Z0-9_-]{1,64}$' },
                description: { type: 'string' },
                parameters: {
                  type: 'object',
                  additionalProperties: true,
                  description: 'JSON schema of the arguments',
                },
                strict: {
                  type: 'boolean',
                  nullable: true,
                  default: false,
                  description:
                    'Enforce the schema exactly (OpenAI strict mode). The schema must then be strict-mode compatible.',
                },
              },
              required: ['name'],
            },
          },
          required: ['type', 'function'],
        },
      },
      tool_choice: {
        description:
          'Whether the model may, must not or must call a tool, or which tool it must call',
        oneOf: [
          { type: 'string', enum: ['auto', 'none', 'required'] },
          {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['function'] },
              function: {
                type: 'object',
                properties: { name: { type: 'string' } },
                required: ['name'],
              },
            },
            required: ['type', 'function'],
          },
        ],
      },
      parallel_tool_calls: {
        type: 'boolean',
        description: 'Whether the model may request several tool calls in one response',
      },
      response_format: {
        type: 'object',
        description:
          'Forces the answer into a format: `json_object` returns valid JSON, `json_schema` returns JSON matching the given schema (structured outputs)',
        properties: {
          type: { type: 'string', enum: ['text', 'json_object', 'json_schema'] },
          json_schema: {
            type: 'object',
            description: 'Required for type json_schema',
            properties: {
              name: { type: 'string', pattern: '^[a-zA-Z0-9_-]{1,64}$' },
              description: { type: 'string' },
              schema: { type: 'object', additionalProperties: true },
              strict: { type: 'boolean', nullable: true, default: false },
            },
            required: ['name', 'schema'],
          },
        },
        required: ['type'],
      },
      stop: {
        nullable: true,
        oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
        description: 'Accepted for compatibility, but ignored',
      },
      seed: {
        type: 'integer',
        nullable: true,
        description: 'Accepted for compatibility, but ignored',
      },
    },
    required: ['model', 'messages'],
    'x-examples': {
      text: {
        summary: 'Text',
        description: 'Chat completion containing only text',
        value: {
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: 'What is the capital of France?',
            },
          ],
          max_tokens: 150,
          temperature: 0.7,
          stream: false,
        },
      },
      tools: {
        summary: 'Function calling',
        description: 'Chat completion with a client-defined tool',
        value: {
          model: 'gpt-5-mini',
          messages: [{ role: 'user', content: 'What is the weather in Munich?' }],
          tools: [
            {
              type: 'function',
              function: {
                name: 'get_weather',
                description: 'Returns the current weather for a city',
                parameters: {
                  type: 'object',
                  properties: { city: { type: 'string' } },
                  required: ['city'],
                },
              },
            },
          ],
          tool_choice: 'auto',
        },
      },
      jsonSchema: {
        summary: 'Structured output',
        description: 'Chat completion whose answer is JSON matching a schema',
        value: {
          model: 'gpt-5-mini',
          messages: [{ role: 'user', content: 'What is the capital of France?' }],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'capital',
              strict: true,
              schema: {
                type: 'object',
                properties: { country: { type: 'string' }, capital: { type: 'string' } },
                required: ['country', 'capital'],
                additionalProperties: false,
              },
            },
          },
        },
      },
      imageUrl: {
        summary: 'Image analysis with URL',
        description: 'Chat completion with image URL',
        value: {
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: 'What do you see in this image?',
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: 'https://fastly.picsum.photos/id/689/200/300.jpg?hmac=vg64_CHvD_VwWyxzKJAAAZswOJG8_8xEdMcP9BHgLJM',
                    detail: 'low',
                  },
                },
              ],
            },
          ],
          max_tokens: 300,
          temperature: 0.7,
          stream: false,
        },
      },
      imageBase64: {
        summary: 'Image analysis with base64',
        description: 'Chat completion with base64 encoded image',
        value: {
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: 'Describe this chart and provide insights about the data trends.',
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/...[truncated for example]',
                    detail: 'auto',
                  },
                },
              ],
            },
          ],
          max_tokens: 500,
          temperature: 0.3,
          stream: false,
        },
      },
      multipleImages: {
        summary: 'Multiple images',
        description: 'Chat completion with multiple images',
        value: {
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: 'Compare these two images and tell me the differences.',
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: 'https://example.com/image1.jpg',
                    detail: 'high',
                  },
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: 'https://example.com/image2.jpg',
                    detail: 'high',
                  },
                },
              ],
            },
          ],
          max_tokens: 400,
          temperature: 0.5,
          stream: false,
        },
      },
    },
  },
  summary: 'Chat completion',
  description:
    'proxy for openai compatible chat completion the standard is not fully implemented. Supports text input, image input, function calling with client-defined tools and structured outputs (response_format). Image input is not supported for all models. If a model does not support image input, the request will fail with a generic 400 error. See examples for usage. Example 1 for generic text usage, example 2-4 for image usage. Usage is metered by the api key and the associated project. If the budget is exceeds the limit, the request will fail with a 429 error. If the provider rejects the request (e.g. an invalid schema), it fails with a 400 error. o3-mini is a reasoning model and does not support max_tokens and temperature due to azure limitations.',
  security: [{ bearerAuth: [] }],
};
