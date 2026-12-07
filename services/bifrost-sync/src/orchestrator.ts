import { randomUUID } from 'node:crypto';

import { syncAll } from './bifrost-sync-core';
import { KubeError } from './kube-client';
import { type Restarter, sleep } from './restarter';
import type { SyncRequest } from './schemas';
import { LockError, type StateStore } from './state-store';
import { ConflictError, type Instance, type RunOutcome, type State, type StatusDto } from './types';

export type Logger = {
  info: (obj: Record<string, unknown>, msg: string) => void;
  error: (obj: Record<string, unknown>, msg: string) => void;
};

export type OrchestratorOptions = {
  adminUsername: string;
  adminPassword: string;
  rolloutTimeoutMs: number;
  restartRetryDelayMs: number;
  onFatal: (error: unknown) => void;
  restartPods?: boolean;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'unknown error');

/** State writes use the ConfigMap version to prevent concurrent runs. */
class RunState {
  constructor(
    private readonly store: StateStore,
    public state: State,
    private version: string,
  ) {}

  async save(patch: Partial<State>): Promise<void> {
    const next = { ...this.state, ...patch };
    this.version = await this.store.write(next, this.version);
    this.state = next;
  }
}

export class Orchestrator {
  private current?: Promise<void>;

  constructor(
    private readonly restarter: Restarter,
    private readonly store: StateStore,
    private readonly options: OrchestratorOptions,
    private readonly log: Logger,
    private readonly sync: typeof syncAll = syncAll,
  ) {}

  whenIdle(): Promise<void> {
    return this.current ?? Promise.resolve();
  }

  async readState(): Promise<State> {
    return (await this.store.read()).state;
  }

  async status(): Promise<StatusDto> {
    const state = await this.readState();
    return {
      phase: state.phase,
      ...(state.run && {
        run: { id: state.run.id, startedAt: state.run.startedAt, step: state.run.step },
      }),
      ...(state.lastRun && { lastRun: state.lastRun }),
      ...(state.lastSyncedHash && { lastSyncedHash: state.lastSyncedHash }),
    };
  }

  /** Resume a rollout; interrupted writes are unknown and must not advance the hash. */
  async recover(): Promise<void> {
    const { state, version } = await this.store.read();
    const run = new RunState(this.store, state, version);
    if (state.phase === 'syncing') {
      const outcome: RunOutcome = {
        result: 'failed',
        errors: [],
        note: 'service restarted during syncing; state unknown',
      };
      if (this.options.restartPods === false) {
        await this.finish(run, outcome, { podsAtLastWrite: [] });
        return;
      }
      await this.prepareRestart(run, outcome);
    }
    if (run.state.phase === 'restarting') {
      this.current = this.rollout(run).catch((error: unknown) => this.fatal(run, error));
    }
  }

  async start(request: SyncRequest): Promise<{ runId: string } | { unchanged: true }> {
    const { state, version } = await this.store.read();
    if (state.phase !== 'idle' && state.phase !== 'failed') {
      throw new ConflictError(`run in progress (phase=${state.phase})`, { runId: state.run?.id });
    }
    if (state.phase === 'idle' && state.lastSyncedHash === request.contentHash) {
      this.log.info({}, 'sync skipped, nothing changed');
      return { unchanged: true };
    }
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
    // Ready pods can still hold stale key IDs after a rejected restart patch.
    const stale = instances.filter((pod) => state.podsAtLastWrite?.includes(pod.id));
    if (stale.length > 0) {
      throw new ConflictError('bifrost pods are older than the last write; restart them', {
        stalePods: stale.map((pod) => pod.name),
      });
    }
    const writer = instances[0];
    if (!writer) throw new ConflictError('there is no bifrost pod to write through');

    const runId = randomUUID();
    const run = new RunState(this.store, state, version);
    try {
      await run.save({
        phase: 'syncing',
        run: {
          id: runId,
          startedAt: new Date().toISOString(),
          contentHash: request.contentHash,
          step: 'sync',
        },
      });
    } catch (error) {
      if (error instanceof LockError) throw new ConflictError('run in progress (lock lost)');
      // A lost response may hide a committed state write. Recover it in the next process.
      this.fatal(run, error);
      throw error;
    }
    this.log.info({ runId, writer: writer.name }, 'sync started');
    this.current = this.execute(run, request, writer).catch((error: unknown) =>
      this.fatal(run, error),
    );
    return { runId };
  }

  private fatal(run: RunState, error: unknown): void {
    this.log.error(
      { runId: run.state.run?.id, error: errorText(error) },
      'state could not be saved, exiting so that recover() can finish the run',
    );
    this.options.onFatal(error);
  }

  private async execute(run: RunState, request: SyncRequest, writer: Instance): Promise<void> {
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
    if (
      this.options.restartPods === false ||
      (outcome.result === 'ok' && (await this.isSingleWriter(writer)))
    ) {
      await this.finish(run, outcome, { podsAtLastWrite: [] });
      return;
    }
    // Even partial writes must reach every pod before another sync can start.
    await this.prepareRestart(run, outcome);
    await this.rollout(run);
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

  private async prepareRestart(run: RunState, outcome: RunOutcome): Promise<void> {
    await run.save({
      phase: 'restarting',
      podsAtLastWrite: (await this.restarter.listInstances()).map((pod) => pod.id),
      run: {
        ...run.state.run!,
        step: 'rollout',
        restartedAt: new Date().toISOString(),
        outcome,
      },
    });
  }

  private async rollout(run: RunState): Promise<void> {
    let outcome = run.state.run!.outcome!;
    try {
      await this.restartWithRetry(run.state.run!.restartedAt!, run.state.run!.id);
      await this.restarter.waitForRollout(this.options.rolloutTimeoutMs);
    } catch (error) {
      outcome = { ...outcome, result: 'failed', note: `rollout: ${errorText(error)}` };
    }
    await this.finish(run, outcome);
  }

  private async finish(
    run: RunState,
    outcome: RunOutcome,
    patch: Pick<State, 'podsAtLastWrite'> = {},
  ): Promise<void> {
    const finishedAt = new Date().toISOString();
    const { id, startedAt, contentHash } = run.state.run!;
    await run.save({
      ...patch,
      phase: outcome.result === 'ok' ? 'idle' : 'failed',
      lastRun: { id, startedAt, finishedAt, ...outcome },
      ...(outcome.result === 'ok' && contentHash
        ? { lastSyncedHash: contentHash, lastSuccessAt: finishedAt }
        : {}),
    });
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
