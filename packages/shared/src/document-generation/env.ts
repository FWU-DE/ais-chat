import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

export const env = createEnv({
  // Empty client prefix means do not expose any variables to the client
  clientPrefix: '',
  client: {},
  emptyStringAsUndefined: true,
  server: {
    gotenbergUrl: z.url().default('http://localhost:8002'),
  },
  runtimeEnv: {
    gotenbergUrl: process.env.GOTENBERG_URL,
  },
});
