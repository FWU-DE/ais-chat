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
              finish_reason: { type: 'string', enum: ['stop', 'tool_calls', 'content_filter'] },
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
      temperature: { type: 'number', default: 1 },
      stream: { type: 'boolean' },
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
      tool_choice: { type: 'string', enum: ['auto', 'none', 'required'] },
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
    'proxy for openai compatible chat completion the standard is not fully implemented. Supports text input, image input and function calling with client-defined tools. Image input is not supported for all models. If a model does not support image input, the request will fail with a generic 400 error. See examples for usage. example1 generic text usage, exampe 2-4 image usage. Usage is metered by the api key and the associated project. If the budget is exceeds the limit, the request will fail with a 429 error. o3-mini is a reasoning model and does not support max_tokens and temperature due to azure limitations.',
  security: [{ bearerAuth: [] }],
};
