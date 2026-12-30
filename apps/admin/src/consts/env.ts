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
    bifrostSyncTokenFile: z.string().min(1).optional(),
    databaseUrl: z.string(),
    keycloakClientId: z.string(),
    keycloakClientSecret: z.string(),
    keycloakIssuer: z.string(),
  },
  client: {},
  createFinalSchema: (shape) =>
    z
      .object(shape)
      .refine(
        ({ bifrostSyncUrl, bifrostSyncToken, bifrostSyncTokenFile }) =>
          !bifrostSyncUrl || !!bifrostSyncTokenFile || !!bifrostSyncToken,
        {
          path: ['bifrostSyncToken'],
          message: 'Bifrost sync requires BIFROST_SYNC_TOKEN_FILE or BIFROST_SYNC_TOKEN',
        },
      ),
  runtimeEnv: {
    bifrostAdminUrl: process.env.BIFROST_ADMIN_URL,
    bifrostAdminUsername: process.env.BIFROST_ADMIN_USERNAME,
    bifrostAdminPassword: process.env.BIFROST_ADMIN_PASSWORD,
    bifrostSyncUrl: process.env.BIFROST_SYNC_URL,
    bifrostSyncToken: process.env.BIFROST_SYNC_TOKEN,
    bifrostSyncTokenFile: process.env.BIFROST_SYNC_TOKEN_FILE,
    databaseUrl: process.env.DATABASE_URL,
    keycloakClientId: process.env.KEYCLOAK_CLIENT_ID,
    keycloakClientSecret: process.env.KEYCLOAK_CLIENT_SECRET,
    keycloakIssuer: process.env.KEYCLOAK_ISSUER,
  },
});
