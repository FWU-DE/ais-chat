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

export type RunOutcome = {
  result: RunResult;
  errors: SyncError[];
  note?: string;
};

export type RunInfo = {
  id: string;
  startedAt: string;
  step: string;
};

export type State = StatusDto & { lastSuccessAt?: string };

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

/** What `GET /v1/status` returns. */
export type StatusDto = {
  phase: Phase;
  run?: RunInfo;
  lastRun?: LastRun;
  lastSyncedHash?: string;
};
