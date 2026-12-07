import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { z } from 'zod';

import { LockError, type StateStore, type Versioned } from './state-store';
import type { State } from './types';

const outcomeSchema = z.object({
  result: z.enum(['ok', 'failed']),
  errors: z.array(z.object({ provider: z.string(), step: z.string(), message: z.string() })),
  note: z.string().optional(),
});
const stateSchema = z.object({
  phase: z.enum(['idle', 'syncing', 'restarting', 'failed']),
  run: z
    .object({
      id: z.string(),
      startedAt: z.string(),
      step: z.string(),
      contentHash: z.string().optional(),
      restartedAt: z.string().optional(),
      outcome: outcomeSchema.optional(),
    })
    .optional(),
  lastRun: outcomeSchema
    .extend({
      id: z.string(),
      startedAt: z.string().optional(),
      finishedAt: z.string(),
    })
    .optional(),
  lastSyncedHash: z.string().optional(),
  lastSuccessAt: z.string().optional(),
  podsAtLastWrite: z.array(z.string()).optional(),
});

/** One service process owns the file. Atomic replacement preserves state across crashes. */
export class FileStateStore implements StateStore {
  private version = randomUUID();
  private pending: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly path: string,
    private state: State,
  ) {}

  static async open(path: string): Promise<FileStateStore> {
    let state: State = { phase: 'idle' };
    try {
      state = stateSchema.parse(JSON.parse(await readFile(path, 'utf8')));
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
        throw new Error('cannot load local sync state', { cause: error });
      }
    }
    if (state.phase !== 'idle' && state.phase !== 'failed' && !state.run) {
      throw new Error('active local sync state has no run');
    }
    if (state.phase === 'restarting')
      throw new Error('local state cannot contain a Kubernetes rollout');
    return new FileStateStore(path, state);
  }

  async read(): Promise<Versioned> {
    await this.pending;
    return { state: structuredClone(this.state), version: this.version };
  }

  write(state: State, version: string): Promise<string> {
    const write = this.pending.then(async () => {
      if (version !== this.version) throw new LockError();
      await mkdir(dirname(this.path), { recursive: true });
      await writeFile(`${this.path}.tmp`, JSON.stringify(state), { mode: 0o600 });
      await rename(`${this.path}.tmp`, this.path);
      this.state = structuredClone(state);
      this.version = randomUUID();
      return this.version;
    });
    this.pending = write.catch(() => {});
    return write;
  }
}
