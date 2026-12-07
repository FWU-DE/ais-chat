export type Phase = 'idle' | 'syncing' | 'restarting' | 'failed';

export type RunResult = 'ok' | 'failed';

export type SyncError = { provider: string; step: string; message: string };

export type LastRun = {
  id: string;
  startedAt?: string;
  finishedAt: string;
  result: RunResult;
  errors: SyncError[];
  note?: string;
};

/** Persisted write result, so a restart can finish the rollout. */
export type RunOutcome = {
  result: RunResult;
  errors: SyncError[];
  note?: string;
};

export type RunInfo = {
  id: string;
  startedAt: string;
  step: string;
  contentHash?: string;
  /** Value of the `restartedAt` annotation of this run. Patching it again with the same value changes nothing. */
  restartedAt?: string;
  outcome?: RunOutcome;
};

export type State = {
  phase: Phase;
  run?: RunInfo;
  lastRun?: LastRun;
  lastSyncedHash?: string;
  lastSuccessAt?: string;
  /**
   * UIDs of the pods that existed when the service last wrote to Bifrost, or may have (taken
   * before the rollout, and after a crash). Such a pod holds the state from before the writes and
   * the old key IDs, and a sync through it would delete keys. A run starts only if none of them
   * exists anymore. The UID is exact: no clock and no timestamp with a resolution of seconds.
   */
  podsAtLastWrite?: string[];
};

export type Instance = {
  id: string;
  name: string;
  baseUrl: string;
  ready: boolean;
  terminating: boolean;
};

export class ConflictError extends Error {
  readonly details: Record<string, unknown>;

  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ConflictError';
    this.details = details;
  }
}

/** What `GET /v1/status` returns. Mapped explicitly from `State`. */
export type StatusDto = {
  phase: Phase;
  run?: { id: string; startedAt: string; step: string };
  lastRun?: LastRun;
  lastSyncedHash?: string;
};
