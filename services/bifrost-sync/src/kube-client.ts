import { request as httpRequest, type RequestOptions } from 'node:http';
import { request as httpsRequest } from 'node:https';

import { KubeConfig } from '@kubernetes/client-node';

export type ClusterConfig = { config: KubeConfig; namespace: string };

export type KubeResponse = { status: number; json: unknown };

/** One call to the Kubernetes API. Injected into the restarter and the state store, so tests can fake it. */
export type KubeRequest = (
  method: string,
  path: string,
  body?: unknown,
  contentType?: string,
) => Promise<KubeResponse>;

export function inClusterConfig(namespace?: string): ClusterConfig {
  if (!process.env.KUBERNETES_SERVICE_HOST || !process.env.KUBERNETES_SERVICE_PORT) {
    throw new Error('not running in a cluster (KUBERNETES_SERVICE_HOST unset)');
  }
  const config = new KubeConfig();
  config.loadFromCluster();
  const clusterNamespace = config.getContextObject(config.getCurrentContext())?.namespace;
  return { config, namespace: namespace ?? clusterNamespace?.trim() ?? 'default' };
}

export class KubeError extends Error {
  readonly status: number;

  constructor(status: number, method: string, path: string) {
    super(`kube ${method} ${path} -> ${status}`);
    this.name = 'KubeError';
    this.status = status;
  }
}

export function createKubeRequest(config: KubeConfig): KubeRequest {
  const cluster = config.getCurrentCluster();
  if (!cluster) throw new Error('Kubernetes cluster is not configured');
  return async (method, path, body, contentType = 'application/json') => {
    const options: RequestOptions = {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': contentType }),
      },
      signal: AbortSignal.timeout(15_000),
    };
    // The client applies cluster-specific CA and refreshes service-account credentials.
    await config.applyToHTTPSOptions(options);
    const url = new URL(path, cluster.server);
    return new Promise<KubeResponse>((resolve, reject) => {
      const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
      const req = request(url, options, (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () => {
          let json: unknown;
          try {
            const text = Buffer.concat(chunks).toString('utf8');
            json = text ? JSON.parse(text) : undefined;
          } catch {
            json = undefined;
          }
          resolve({ status: response.statusCode ?? 0, json });
        });
      });
      req.on('error', reject);
      req.end(body === undefined ? undefined : JSON.stringify(body));
    });
  };
}
