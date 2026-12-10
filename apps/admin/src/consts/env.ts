import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

export const env = createEnv({
  emptyStringAsUndefined: true,
  server: {
    bifrostAdminUrl: z.url().optional(),
    bifrostAdminUsername: z.string().optional(),
    bifrostAdminPassword: z.string().optional(),
    bifrostSyncUrl: z.url({ protocol: /^https?$/ }).optional(),
    bifrostSyncToken: z.string().min(16).optional(),
    databaseUrl: z.string(),
    keycloakClientId: z.string(),
    keycloakClientSecret: z.string(),
    keycloakIssuer: z.string(),
  },
  client: {},
  createFinalSchema: (shape) =>
    z
      .object(shape)
      .refine(({ bifrostSyncUrl, bifrostSyncToken }) => !bifrostSyncUrl || !!bifrostSyncToken, {
        path: ['bifrostSyncToken'],
        message: 'BIFROST_SYNC_TOKEN is required when BIFROST_SYNC_URL is set',
      }),
  runtimeEnv: {
    bifrostAdminUrl: process.env.BIFROST_ADMIN_URL,
    bifrostAdminUsername: process.env.BIFROST_ADMIN_USERNAME,
    bifrostAdminPassword: process.env.BIFROST_ADMIN_PASSWORD,
    bifrostSyncUrl: process.env.BIFROST_SYNC_URL,
    bifrostSyncToken: process.env.BIFROST_SYNC_TOKEN,
    databaseUrl: process.env.DATABASE_URL,
    keycloakClientId: process.env.KEYCLOAK_CLIENT_ID,
    keycloakClientSecret: process.env.KEYCLOAK_CLIENT_SECRET,
    keycloakIssuer: process.env.KEYCLOAK_ISSUER,
  },
});
