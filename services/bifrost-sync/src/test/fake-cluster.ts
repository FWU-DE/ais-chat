import type { Restarter } from '../restarter';
import type { Instance } from '../types';

/** Pod metadata and restart behavior only; Bifrost writes are mocked separately. */
export class FakeCluster implements Restarter {
  readonly patches: string[] = [];
  rolloutStuck = false;
  rolloutBlocked = false;
  restartFailures: Error[] = [];
  restartCalls = 0;
  replicas: number;
  instances: Instance[] = [];
  private annotation?: string;
  private rolloutPending = false;
  private counter = 0;

  constructor(replicas = 2) {
    this.replicas = replicas;
    this.replaceAllPods();
  }

  private addPod(): void {
    const name = `bifrost-${String.fromCharCode(97 + this.counter++)}`;
    this.instances.push({
      id: name,
      name,
      baseUrl: `http://${name}:8080`,
      ready: true,
      terminating: false,
    });
  }

  setReady(name: string, ready: boolean): void {
    this.instances.find((pod) => pod.name === name)!.ready = ready;
  }

  removePod(name: string): void {
    this.instances = this.instances.filter((pod) => pod.name !== name);
  }

  replaceAllPods(): void {
    this.rolloutPending = false;
    this.instances = [];
    for (let i = 0; i < this.replicas; i++) this.addPod();
  }

  replaceOnePod(name: string): void {
    this.removePod(name);
    this.addPod();
  }

  uids(): string[] {
    return this.instances.map((pod) => pod.id);
  }
  listInstances(): Promise<Instance[]> {
    return Promise.resolve(structuredClone(this.instances));
  }
  desiredReplicas(): Promise<number> {
    return Promise.resolve(this.replicas);
  }
  rolloutComplete(): Promise<boolean> {
    return Promise.resolve(!this.rolloutPending && !this.rolloutBlocked);
  }

  restart(restartedAt: string): Promise<void> {
    this.restartCalls++;
    const failure = this.restartFailures.shift();
    if (failure) return Promise.reject(failure);
    if (this.annotation !== restartedAt) {
      this.annotation = restartedAt;
      this.patches.push(restartedAt);
      this.rolloutPending = true;
    }
    return Promise.resolve();
  }

  waitForRollout(): Promise<void> {
    if (this.rolloutStuck) return Promise.reject(new Error('rollout not complete after 1 ms'));
    if (this.rolloutPending) this.replaceAllPods();
    return Promise.resolve();
  }
}
