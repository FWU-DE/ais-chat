import { AuthenticationV1Api } from '@kubernetes/client-node';

import { env } from './env';
import { createKubeRequest, inClusterConfig } from './kube-client';
import { KubernetesDeploymentRestarter } from './kubernetes-deployment-restarter';
import { LocalBifrost } from './local-bifrost';
import { logger } from './logger';
import { Orchestrator } from './orchestrator';
import type { Restarter } from './restarter';
import { createServer, type ServerOptions } from './server';
import { createTokenReviewer } from './token-review';

let restarter: Restarter;
let authentication: ServerOptions;
if (env.bifrostSyncAuthMode === 'token-review') {
  const kube = inClusterConfig();
  authentication = {
    reviewToken: createTokenReviewer(
      kube.config.makeApiClient(AuthenticationV1Api),
      env.adminServiceAccount!,
    ),
  };
} else {
  authentication = { token: env.bifrostSyncToken! };
}
if (env.mode === 'local') {
  if (!env.bifrostAdminUrl) throw new Error('local mode requires BIFROST_ADMIN_URL');
  restarter = new LocalBifrost(env.bifrostAdminUrl);
} else {
  if (!env.deploymentName) {
    throw new Error('kubernetes mode requires DEPLOYMENT_NAME');
  }
  const kube = inClusterConfig(env.namespace);
  const request = createKubeRequest(kube.config);
  restarter = new KubernetesDeploymentRestarter(request, {
    namespace: kube.namespace,
    deployment: env.deploymentName,
    port: env.podPort,
    pollMs: env.pollMs,
  });
}

const orchestrator = new Orchestrator(
  restarter,
  {
    adminUsername: env.bifrostAdminUsername,
    adminPassword: env.bifrostAdminPassword,
    rolloutTimeoutMs: env.rolloutTimeoutMs,
    restartRetryDelayMs: env.restartRetryDelayMs,
    restartPods: env.mode !== 'local',
  },
  logger,
);
const server = createServer(orchestrator, authentication, logger);

let shuttingDown = false;
const shutdown = async (): Promise<void> => {
  if (shuttingDown) return;
  shuttingDown = true;
  await server.close();
  await orchestrator.whenIdle();
};
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());

try {
  await server.listen({ port: env.port, host: env.host });
  logger.info({ mode: env.mode, deployment: env.deploymentName }, 'listening');
} catch (error) {
  logger.error({ error: error instanceof Error ? error.message : 'unknown' }, 'startup failed');
  process.exitCode = 1;
}
