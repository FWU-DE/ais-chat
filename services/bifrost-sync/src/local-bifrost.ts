import type { Restarter } from './restarter';
import type { Instance } from './types';

/** One directly addressed Bifrost process; no container-management privileges. */
export class LocalBifrost implements Restarter {
  constructor(private readonly baseUrl: string) {}

  async listInstances(): Promise<Instance[]> {
    let ready = false;
    try {
      const response = await fetch(new URL('/health', this.baseUrl), {
        signal: AbortSignal.timeout(5000),
      });
      await response.arrayBuffer();
      ready = response.ok;
    } catch {
      // Unreachable Bifrost rejects the sync before writes begin.
    }
    return [
      { id: this.baseUrl, name: 'bifrost', baseUrl: this.baseUrl, ready, terminating: false },
    ];
  }

  desiredReplicas(): Promise<number> {
    return Promise.resolve(1);
  }
  rolloutComplete(): Promise<boolean> {
    return Promise.resolve(true);
  }
  restart(): Promise<void> {
    return Promise.reject(new Error('local mode does not restart Bifrost'));
  }
  waitForRollout(): Promise<void> {
    return Promise.reject(new Error('local mode has no rollout'));
  }
}
