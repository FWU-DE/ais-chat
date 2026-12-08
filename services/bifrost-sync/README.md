# bifrost-sync

Receives the desired provider config from telli-admin and writes it through one Bifrost pod. Multi-pod deployments then restart via a rolling update; a successful sync needs no restart if the sole ready pod is still the writer and the Deployment wants one replica. Bifrost pods keep config in memory; writing through a stale pod can delete keys.

## Flow

1. Check the in-memory phase and hash. A pending or active run returns `409`; an unchanged hash in `idle` returns `200 { unchanged: true }` without writes or restarts.
2. Require a complete Deployment rollout and the desired number of Ready pods before entering `syncing`.
3. Write providers, keys, stale-provider deletions and virtual-key access through one pod's IP.
4. If writes succeeded and the same Ready writer is still the sole pod in a complete single-replica Deployment, skip the restart. Otherwise enter `restarting`, patch `kubectl.kubernetes.io/restartedAt` and wait for the rolling update. Local mode skips the restart.
5. Finish as `ok` or `failed`. Update `lastSyncedHash` only after successful writes and any required rollout. A failed sync can be retried with the same hash.

There is no read-back verification or rollback. Partial write failures still restart the pods so they load the same database state; the run ends `failed` and the caller can retry once the pods are ready.

Replica checks are not atomic with external scaling. Coordinate scaling with config syncs; a pod created during writes may load an intermediate database state.

On SIGTERM or SIGINT, the service closes the HTTP server and waits for the active sync or rollout. If the process is killed first, there is no automatic recovery. The hash, phase and last run reset on startup.

## API

Calls except `/healthz` require `Authorization: Bearer <BIFROST_SYNC_TOKEN>`. Bodies contain clear-text provider keys and are not logged.

- `POST /v1/syncs`: `{ contentHash, providers }`. Returns `202 { runId }`, `200 { unchanged: true }`, `409` for unmet preconditions or `422` for invalid data. An empty provider list removes all managed providers; the Admin UI should request confirmation.
- `GET /v1/status`: `phase`, `run`, `lastRun`, `lastSyncedHash`.
- `GET /healthz`: process health, no token.
- `GET /metrics`: in-memory phase and last-success timestamp.

The caller supplies a stable hash of the complete desired config, including credentials. Hash comparison uses the last successful sync, not a live database read; manual Bifrost changes are not detected.

## Kubernetes

Run one service replica with `strategy: Recreate`: the in-memory lock does not coordinate multiple processes. Set `enableServiceLinks: false`. The Kubernetes client loads in-cluster credentials and applies the cluster CA only to Kubernetes requests; `NODE_EXTRA_CA_CERTS` is not required.

The service account needs these permissions in the Bifrost namespace:

| Resource      | Verbs      | Restriction                                           |
| ------------- | ---------- | ----------------------------------------------------- |
| `pods`        | get, list  | selected via the Bifrost Deployment's `spec.selector` |
| `deployments` | get, patch | Bifrost Deployment via `resourceNames`                |

No pod eviction or PodDisruptionBudget is required by the service. Deployment patch permission covers the whole template; Kubernetes RBAC cannot restrict it to the restart annotation.

If the rollout fails or the sync service exits mid-sync, fix the cause, run `kubectl rollout restart deployment/<bifrost> -n <namespace>`, and wait for the rollout before retrying. Ready pods may still have stale configuration; the service does not track or block them after a failed restart patch.

The rollout wait ends early when Kubernetes reports `Progressing=False` with `ProgressDeadlineExceeded` for the observed Deployment generation; otherwise `ROLLOUT_TIMEOUT_MS` bounds the wait.

Bifrost readiness must reflect its ability to load the config. The service trusts Kubernetes readiness and does not detect a pod that reports Ready but cannot decrypt credentials. Rolling restarts can cut requests exceeding the Deployment's termination grace period.

## Configuration

| Variable                                                  | Default                     | Meaning                                                          |
| --------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------- |
| `BIFROST_SYNC_TOKEN`                                      | required, min. 16 chars     | Bearer token                                                     |
| `BIFROST_ADMIN_USERNAME`, `BIFROST_ADMIN_PASSWORD`        | required                    | Bifrost admin credentials                                        |
| `DEPLOYMENT_NAME`                                         | required in Kubernetes mode | Bifrost Deployment; pod selection comes from its `spec.selector` |
| `POD_PORT`                                                | `8080`                      | Bifrost port on pod IPs                                          |
| `NAMESPACE`                                               | service-account namespace   | Bifrost Deployment namespace                                     |
| `ROLLOUT_TIMEOUT_MS`, `POLL_MS`, `RESTART_RETRY_DELAY_MS` | `600000`, `2000`, `2000`    | Rollout deadline and retry intervals                             |
| `PORT`, `HOST`, `LOG_LEVEL`                               | `8080`, `0.0.0.0`, `info`   | HTTP and logging settings                                        |
| `SYNC_MODE`                                               | `kubernetes`                | `kubernetes` or `local`                                          |
| `BIFROST_ADMIN_URL`                                       | required in local mode      | Direct URL of the single Bifrost instance                        |

Restart patches retry up to three times on network errors, `429` and `5xx`, reusing the same annotation value. Replica count comes from the Deployment. Use `POD_PORT`, not `BIFROST_PORT`, which Kubernetes service links may populate with a `tcp://…` URL.

## Local Docker setup

Start the optional service alongside the single Bifrost container:

```sh
docker compose -f devops/docker/docker-compose.local.yml --profile bifrost-sync up -d --build bifrost-sync
```

The service uses `SYNC_MODE=local`, checks Bifrost's `/health` and writes through `BIFROST_ADMIN_URL`. It never restarts containers and needs no Docker socket or state volume.

The host port defaults to `8090` (`BIFROST_SYNC_HOST_PORT` overrides it); the local bearer token defaults to `local-bifrost-sync-token` (`BIFROST_SYNC_TOKEN` overrides it). Submit `{ contentHash, providers }` to `POST /v1/syncs` and poll `GET /v1/status`. Use only dummy credentials when trying the API; an empty provider list deletes managed providers.

For a host process, set `SYNC_MODE=local`, `BIFROST_ADMIN_URL`, `BIFROST_ADMIN_USERNAME`, `BIFROST_ADMIN_PASSWORD`, `BIFROST_SYNC_TOKEN` and `PORT`, then run `pnpm --filter @ais-chat/bifrost-sync-service start`. Kubernetes variables are not required in local mode; `SYNC_MODE` defaults to `kubernetes`.

After interrupted writes, retry the desired config once Bifrost is healthy. Local mode addresses one Bifrost instance only; multiple instances outside Kubernetes are not supported.

The Admin app still uses the direct-write path. This PR supplies the service API, not the Admin caller or a `BIFROST_SYNC_URL` switch.

## Tests

`pnpm --filter @ais-chat/bifrost-sync-service test` runs Docker-free unit tests. Orchestrator tests mock the sync boundary with Vitest; the cluster fake models pod metadata and restarts, not Bifrost's database or HTTP API.

`pnpm --filter @ais-chat/bifrost-sync-service test:integration` requires Docker and starts an isolated Bifrost container through Testcontainers, using the image version and config from local Compose. It checks provider/key writes, persistence after restart, stale-provider deletion and virtual-key access; it does not exercise Kubernetes rollouts or call real LLM providers.
