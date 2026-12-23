import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

const inCluster = Boolean(
  process.env.KUBERNETES_SERVICE_HOST && process.env.KUBERNETES_SERVICE_PORT,
);

export const env = createEnv({
  clientPrefix: '',
  client: {},
  emptyStringAsUndefined: true,
  server: {
    mode: z.enum(['kubernetes', 'local']).default(inCluster ? 'kubernetes' : 'local'),
    bifrostAdminUrl: z.url().optional(),
    bifrostSyncAuthMode: z.enum(['static', 'token-review']).default('static'),
    bifrostSyncToken: z.string().min(16).optional(),
    adminServiceAccount: z
      .string()
      .regex(/^system:serviceaccount:[a-z0-9-]+:[a-z0-9.-]+$/)
      .optional(),
    bifrostAdminUsername: z.string(),
    bifrostAdminPassword: z.string(),
    namespace: z.string().optional(),
    deploymentName: z.string().optional(),
    podPort: z.coerce.number().int().default(8080),
    rolloutTimeoutMs: z.coerce.number().int().default(600_000),
    restartRetryDelayMs: z.coerce.number().int().default(2000),
    pollMs: z.coerce.number().int().default(2000),
    logLevel: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    host: z.string().default('0.0.0.0'),
    port: z.coerce.number().int().default(8080),
  },
  createFinalSchema: (shape) =>
    z.object(shape).superRefine((value, ctx) => {
      if (value.bifrostSyncAuthMode === 'static' && !value.bifrostSyncToken) {
        ctx.addIssue({
          code: 'custom',
          path: ['bifrostSyncToken'],
          message: 'Static authentication requires BIFROST_SYNC_TOKEN',
        });
      }
      if (value.bifrostSyncAuthMode === 'token-review') {
        if (value.mode !== 'kubernetes') {
          ctx.addIssue({
            code: 'custom',
            path: ['mode'],
            message: 'TokenReview requires Kubernetes mode',
          });
        }
        if (!value.adminServiceAccount)
          ctx.addIssue({
            code: 'custom',
            path: ['adminServiceAccount'],
            message: 'TokenReview requires the exact admin service account',
          });
      }
    }),
  runtimeEnv: {
    mode: process.env.SYNC_MODE,
    bifrostAdminUrl: process.env.BIFROST_ADMIN_URL,
    bifrostSyncToken: process.env.BIFROST_SYNC_TOKEN,
    bifrostSyncAuthMode: process.env.BIFROST_SYNC_AUTH_MODE,
    adminServiceAccount: process.env.BIFROST_SYNC_ADMIN_SERVICE_ACCOUNT,
    bifrostAdminUsername: process.env.BIFROST_ADMIN_USERNAME,
    bifrostAdminPassword: process.env.BIFROST_ADMIN_PASSWORD,
    namespace: process.env.NAMESPACE,
    deploymentName: process.env.DEPLOYMENT_NAME,
    podPort: process.env.POD_PORT,
    rolloutTimeoutMs: process.env.ROLLOUT_TIMEOUT_MS,
    restartRetryDelayMs: process.env.RESTART_RETRY_DELAY_MS,
    pollMs: process.env.POLL_MS,
    logLevel: process.env.LOG_LEVEL,
    host: process.env.HOST,
    port: process.env.PORT,
  },
});

if (env.mode === 'kubernetes' && !inCluster) {
  throw new Error('kubernetes mode requires KUBERNETES_SERVICE_HOST and KUBERNETES_SERVICE_PORT');
}
