import type { SyncStatus } from '@ais-chat/api-database/bifrost-provider-sync/contract';

export type State = SyncStatus & { lastSyncedHash?: string; lastSuccessAt?: string };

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
