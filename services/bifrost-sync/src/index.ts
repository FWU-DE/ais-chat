import { env } from './env';
import { FileStateStore } from './file-state-store';
import { createKubeRequest, inClusterConfig } from './kube-client';
import { KubernetesDeploymentRestarter } from './kubernetes-deployment-restarter';
import { LocalBifrost } from './local-bifrost';
import { logger } from './logger';
import { Orchestrator } from './orchestrator';
import type { Restarter } from './restarter';
import { createServer } from './server';
import { start } from './start';
import { ConfigMapStateStore, type StateStore } from './state-store';

let restarter: Restarter;
let store: StateStore;
if (env.mode === 'local') {
  if (!env.bifrostAdminUrl) throw new Error('local mode requires BIFROST_ADMIN_URL');
  restarter = new LocalBifrost(env.bifrostAdminUrl);
  store = await FileStateStore.open(env.stateFile);
} else {
  if (!env.deploymentName || !env.podSelector) {
    throw new Error('kubernetes mode requires DEPLOYMENT_NAME and POD_SELECTOR');
  }
  const kube = inClusterConfig(env.namespace);
  const request = createKubeRequest(kube);
  restarter = new KubernetesDeploymentRestarter(request, {
    namespace: kube.namespace,
    deployment: env.deploymentName,
    selector: env.podSelector,
    port: env.podPort,
    pollMs: env.pollMs,
  });
  store = new ConfigMapStateStore(request, kube.namespace, env.stateConfigMap);
}

const orchestrator = new Orchestrator(
  restarter,
  store,
  {
    adminUsername: env.bifrostAdminUsername,
    adminPassword: env.bifrostAdminPassword,
    rolloutTimeoutMs: env.rolloutTimeoutMs,
    restartRetryDelayMs: env.restartRetryDelayMs,
    onFatal: () => process.exit(1),
    restartPods: env.mode !== 'local',
  },
  logger,
);
const server = createServer(orchestrator, { token: env.bifrostSyncToken });

let shuttingDown = false;
const shutdown = async (): Promise<void> => {
  if (shuttingDown) return;
  shuttingDown = true;
  await server.close();
};
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());

try {
  await start(orchestrator, server, { port: env.port, host: env.host });
  logger.info({ mode: env.mode, deployment: env.deploymentName }, 'listening');
} catch (error) {
  logger.error({ error: error instanceof Error ? error.message : 'unknown' }, 'startup failed');
  process.exitCode = 1;
}
