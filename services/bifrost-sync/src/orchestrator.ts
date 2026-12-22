import { randomUUID } from 'node:crypto';

import type {
  RunInfo,
  RunOutcome,
  SyncCheckStatus,
  SyncRequest,
  SyncStatus,
} from '@ais-chat/api-database/bifrost-provider-sync/contract';
import type { BifrostProviderConfig } from '@ais-chat/api-database/bifrost-provider-sync/core';

import { syncAll } from './bifrost-sync-core';
import { hashProviderConfigs } from './hash-provider-configs';
import { KubeError } from './kube-client';
import { type Restarter, sleep } from './restarter';
import { ConflictError, type Instance, type State } from './types';

export type Logger = {
  info: (obj: Record<string, unknown>, msg: string) => void;
  error: (obj: Record<string, unknown>, msg: string) => void;
};

export type OrchestratorOptions = {
  adminUsername: string;
  adminPassword: string;
  rolloutTimeoutMs: number;
  restartRetryDelayMs: number;
  restartPods?: boolean;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'unknown error');

export class Orchestrator {
  private state: State = { phase: 'idle' };
  private starting = false;
  private current?: Promise<void>;

  constructor(
    private readonly restarter: Restarter,
    private readonly options: OrchestratorOptions,
    private readonly log: Logger,
    private readonly sync: typeof syncAll = syncAll,
  ) {}

  whenIdle(): Promise<void> {
    return this.current ?? Promise.resolve();
  }

  metrics(): Pick<State, 'phase' | 'lastSuccessAt'> {
    const { phase, lastSuccessAt } = this.state;
    return { phase, lastSuccessAt };
  }

  status(): SyncStatus {
    const { phase, run, lastRun, lastSyncedHash } = this.state;
    return { phase, run, lastRun, lastSyncedHash };
  }

  check(providers: BifrostProviderConfig[]): SyncCheckStatus {
    const { phase, run, lastRun, lastSyncedHash } = this.state;
    let configuration: SyncCheckStatus['configuration'] = 'unknown';
    if (phase === 'failed') {
      // A failed sync can have partially written a different configuration.
      configuration = 'needs-sync';
    } else if (phase === 'idle' && lastSyncedHash !== undefined) {
      configuration = hashProviderConfigs(providers) === lastSyncedHash ? 'synced' : 'needs-sync';
    }
    return { phase, run, lastRun, configuration };
  }

  async start(request: SyncRequest): Promise<{ runId: string } | { unchanged: true }> {
    if (this.starting || this.current) {
      throw new ConflictError('sync already in progress', { runId: this.state.run?.id });
    }
    const { lastRun } = this.state;
    if (lastRun?.note?.startsWith('rollout:') && request.restartedAfterRunId !== lastRun.id) {
      throw new ConflictError('restart Bifrost before retrying', {
        rolloutFailureRunId: lastRun.id,
      });
    }
    const contentHash = hashProviderConfigs(request.providers);
    if (this.state.phase === 'idle' && this.state.lastSyncedHash === contentHash) {
      this.log.info({}, 'sync skipped, nothing changed');
      return { unchanged: true };
    }
    this.starting = true;
    try {
      const writer = await this.selectWriter();
      const run = { id: randomUUID(), startedAt: new Date().toISOString(), step: 'sync' };
      this.state = { ...this.state, phase: 'syncing', run };
      this.log.info({ runId: run.id, writer: writer.name }, 'sync started');
      this.current = this.execute(run, request, writer, contentHash).finally(() => {
        this.current = undefined;
      });
      return { runId: run.id };
    } finally {
      this.starting = false;
    }
  }

  private async selectWriter(): Promise<Instance> {
    if (!(await this.restarter.rolloutComplete())) {
      throw new ConflictError('a rollout is not complete; all pods must run the current template');
    }
    const [instances, wanted] = await Promise.all([
      this.restarter.listInstances(),
      this.restarter.desiredReplicas(),
    ]);
    if (instances.length !== wanted || instances.some((pod) => !pod.ready || !pod.baseUrl)) {
      throw new ConflictError('not all bifrost pods are ready', {
        desiredReplicas: wanted,
        pods: instances.map(({ name, ready, terminating }) => ({ name, ready, terminating })),
      });
    }
    const writer = instances[0];
    if (!writer) throw new ConflictError('there is no bifrost pod to write through');
    return writer;
  }

  private async execute(
    run: RunInfo,
    request: SyncRequest,
    writer: Instance,
    contentHash: string,
  ): Promise<void> {
    let outcome: RunOutcome;
    try {
      const errors = await this.sync(
        {
          baseUrl: writer.baseUrl,
          username: this.options.adminUsername,
          password: this.options.adminPassword,
        },
        request.providers,
      );
      outcome = { result: errors.length > 0 ? 'failed' : 'ok', errors };
    } catch {
      // Do not expose unexpected upstream errors: they may contain provider keys.
      outcome = { result: 'failed', errors: [], note: 'unexpected error during sync' };
    }
    try {
      // Even partial writes can leave non-writer pods with stale configuration.
      if (
        this.options.restartPods !== false &&
        (outcome.result !== 'ok' || !(await this.isSingleWriter(writer)))
      ) {
        this.state = { ...this.state, phase: 'restarting', run: { ...run, step: 'rollout' } };
        await this.restartWithRetry(new Date().toISOString(), run.id);
        await this.restarter.waitForRollout(this.options.rolloutTimeoutMs);
      }
    } catch (error) {
      outcome = {
        ...outcome,
        result: 'failed',
        note: `rollout: ${errorText(error)}; restart Bifrost before retrying`,
      };
    }
    this.finish(run, outcome, contentHash);
  }

  private async isSingleWriter(writer: Instance): Promise<boolean> {
    const [instances, wanted, rolloutComplete] = await Promise.all([
      this.restarter.listInstances(),
      this.restarter.desiredReplicas(),
      this.restarter.rolloutComplete(),
    ]);
    const pod = instances[0];
    return (
      wanted === 1 &&
      instances.length === 1 &&
      pod?.id === writer.id &&
      pod.ready &&
      !pod.terminating &&
      rolloutComplete
    );
  }

  private finish({ id, startedAt }: RunInfo, outcome: RunOutcome, contentHash: string): void {
    const finishedAt = new Date().toISOString();
    this.state = {
      ...this.state,
      run: undefined,
      phase: outcome.result === 'ok' ? 'idle' : 'failed',
      lastRun: { id, startedAt, finishedAt, ...outcome },
      ...(outcome.result === 'ok'
        ? { lastSyncedHash: contentHash, lastSuccessAt: finishedAt }
        : {}),
    };
    const details = {
      runId: id,
      errors: outcome.errors.map(({ provider, step }) => ({ provider, step })),
      note: outcome.note,
    };
    if (outcome.result === 'failed') this.log.error(details, 'run failed');
    else this.log.info({ runId: id }, 'sync done');
  }

  /** Reuse the annotation value: retrying a lost patch response must not restart twice. */
  private async restartWithRetry(restartedAt: string, runId: string): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.restarter.restart(restartedAt);
        return;
      } catch (error) {
        const transient =
          !(error instanceof KubeError) || error.status === 429 || error.status >= 500;
        if (attempt >= 3 || !transient) throw error;
        this.log.error(
          { runId, attempt, error: errorText(error) },
          'restart patch failed, retrying',
        );
        await sleep(this.options.restartRetryDelayMs);
      }
    }
  }
}
