# bifrost-sync

Receives the desired provider config from telli-admin and writes it through one Bifrost pod. Multi-pod deployments then restart via a rolling update; a successful sync needs no restart if the sole ready pod is still the writer and the Deployment wants one replica. Bifrost pods keep config in memory; writing through a stale pod can delete keys.

## Flow

1. Check the persisted phase and hash. An active run returns `409`; an unchanged hash in `idle` returns `200 { unchanged: true }` without writes or restarts.
2. Require a complete Deployment rollout, the desired number of Ready pods and no pod from before the last write. Save `syncing` in the state ConfigMap using its `resourceVersion` as an optimistic lock.
3. Write providers, keys, stale-provider deletions and virtual-key access through one pod's IP.
4. After successful writes, check the Deployment and pods again. If one replica is desired and only the same ready writer exists with a complete rollout, finish without restarting or marking the writer stale. Otherwise save `restarting`, patch `kubectl.kubernetes.io/restartedAt` and wait for the rolling update. Kubernetes controls the pace.
5. Finish as `ok` or `failed`. Update `lastSyncedHash` only after successful writes and rollout.

There is no read-back verification or rollback. Partial write failures still restart the pods so they load the same database state; the run ends `failed` and the caller can retry once the pods are ready.

Replica checks are not atomic with external scaling. Coordinate scaling with config syncs; a pod created during writes may load an intermediate database state.

On startup, interrupted writes become `failed` and trigger a restart. An interrupted rollout resumes with the persisted annotation value, without starting a second rollout. Failed state writes terminate the process so startup recovery can continue.

On SIGTERM or SIGINT, the service closes the HTTP server and waits for the active sync or rollout. Set `terminationGracePeriodSeconds` to allow it to finish; if Kubernetes kills the process first, startup recovery handles the persisted phase (local mode marks interrupted writes `failed` without restarting Bifrost).

## API

Calls except `/healthz` require `Authorization: Bearer <BIFROST_SYNC_TOKEN>`. Bodies contain clear-text provider keys and are not logged.

- `POST /v1/syncs`: `{ contentHash, providers }`. Returns `202 { runId }`, `200 { unchanged: true }`, `409` for unmet preconditions or `422` for invalid data. An empty provider list removes all managed providers; the Admin UI should request confirmation.
- `GET /v1/status`: `phase`, `run`, `lastRun`, `lastSyncedHash`.
- `GET /healthz`: process health, no token.
- `GET /metrics`: persisted phase and last-success timestamp.

The caller supplies a stable hash of the complete desired config, including credentials. Hash comparison uses the last successful sync, not a live database read; manual Bifrost changes are not detected.

## Kubernetes

Run one service replica with `strategy: Recreate`: a second process would mistake an active sync for interrupted writes. Set `enableServiceLinks: false`. The Kubernetes client loads in-cluster credentials and applies the cluster CA only to Kubernetes requests; `NODE_EXTRA_CA_CERTS` is not required.

Pre-create the state ConfigMap. The service account needs these permissions in the Bifrost namespace:

| Resource      | Verbs       | Restriction                                           |
| ------------- | ----------- | ----------------------------------------------------- |
| `pods`        | get, list   | selected via the Bifrost Deployment's `spec.selector` |
| `deployments` | get, patch  | Bifrost Deployment via `resourceNames`                |
| `configmaps`  | get, update | state ConfigMap via `resourceNames`                   |

No pod eviction or PodDisruptionBudget is required by the service. Deployment patch permission covers the whole template; Kubernetes RBAC cannot restrict it to the restart annotation.

If a restart patch fails or a rollout hangs, pods from before the writes block further syncs even if Ready. Fix the cause and run `kubectl rollout restart deployment/<bifrost> -n <namespace>`; replacing all stale pods lifts the block.

The rollout wait ends early when Kubernetes reports `Progressing=False` with `ProgressDeadlineExceeded` for the observed Deployment generation; otherwise `ROLLOUT_TIMEOUT_MS` bounds the wait.

Bifrost readiness must reflect its ability to load the config. The service trusts Kubernetes readiness and does not detect a pod that reports Ready but cannot decrypt credentials. Rolling restarts can cut requests exceeding the Deployment's termination grace period.

## Configuration

| Variable                                                  | Default                                         | Meaning                                                          |
| --------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| `BIFROST_SYNC_TOKEN`                                      | required, min. 16 chars                         | Bearer token                                                     |
| `BIFROST_ADMIN_USERNAME`, `BIFROST_ADMIN_PASSWORD`        | required                                        | Bifrost admin credentials                                        |
| `DEPLOYMENT_NAME`                                         | required in Kubernetes mode                     | Bifrost Deployment; pod selection comes from its `spec.selector` |
| `POD_PORT`                                                | `8080`                                          | Bifrost port on pod IPs                                          |
| `NAMESPACE`, `STATE_CONFIGMAP`                            | service-account namespace, `bifrost-sync-state` | State location                                                   |
| `ROLLOUT_TIMEOUT_MS`, `POLL_MS`, `RESTART_RETRY_DELAY_MS` | `600000`, `2000`, `2000`                        | Rollout deadline and retry intervals                             |
| `PORT`, `HOST`, `LOG_LEVEL`                               | `8080`, `0.0.0.0`, `info`                       | HTTP and logging settings                                        |
| `SYNC_MODE`                                               | `kubernetes`                                    | `kubernetes` or `local`                                          |
| `BIFROST_ADMIN_URL`                                       | required in local mode                          | Direct URL of the single Bifrost instance                        |
| `STATE_FILE`                                              | `./bifrost-sync-state.json`                     | Local state file; use a persistent volume in Docker              |

Restart patches retry up to three times on network errors, `429` and `5xx`, reusing the same annotation value. Replica count comes from the Deployment. Use `POD_PORT`, not `BIFROST_PORT`, which Kubernetes service links may populate with a `tcp://…` URL.

## Local Docker setup

Start the optional service alongside the single Bifrost container:

```sh
docker compose -f devops/docker/docker-compose.local.yml --profile bifrost-sync up -d --build bifrost-sync
```

The service uses `SYNC_MODE=local`, checks Bifrost's `/health` and writes through `BIFROST_ADMIN_URL`. It never restarts containers, including after failed or interrupted writes, and needs no Docker socket. `STATE_FILE` persists phase and hash in the `bifrost_sync_data` volume; run only one process per state file.

The host port defaults to `8090` (`BIFROST_SYNC_HOST_PORT` overrides it); the local bearer token defaults to `local-bifrost-sync-token` (`BIFROST_SYNC_TOKEN` overrides it). Submit `{ contentHash, providers }` to `POST /v1/syncs` and poll `GET /v1/status`. Use only dummy credentials when trying the API; an empty provider list deletes managed providers.

For a host process, set `SYNC_MODE=local`, `BIFROST_ADMIN_URL`, `BIFROST_ADMIN_USERNAME`, `BIFROST_ADMIN_PASSWORD`, `BIFROST_SYNC_TOKEN`, `STATE_FILE` and `PORT`, then run `pnpm --filter @ais-chat/bifrost-sync-service start`. Kubernetes variables are not required in local mode; `SYNC_MODE` defaults to `kubernetes`.

After interrupted writes, local recovery marks the run `failed` without advancing the hash. Retry the desired config after Bifrost is healthy. Local mode addresses one Bifrost instance only; multiple instances outside Kubernetes are not supported.

The Admin app still uses the direct-write path. This PR supplies the service API, not the Admin caller or a `BIFROST_SYNC_URL` switch.

## Tests

`pnpm --filter @ais-chat/bifrost-sync-service test` runs Docker-free unit tests. Orchestrator tests mock the sync boundary with Vitest; the cluster fake models pod metadata and restarts, not Bifrost's database or HTTP API.

`pnpm --filter @ais-chat/bifrost-sync-service test:integration` requires Docker and starts an isolated Bifrost container through Testcontainers, using the image version and config from local Compose. It checks provider/key writes, persistence after restart, stale-provider deletion and virtual-key access; it does not exercise Kubernetes rollouts or call real LLM providers.
