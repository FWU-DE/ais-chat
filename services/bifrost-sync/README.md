# bifrost-sync

Receives the desired provider config from telli-admin, writes it through one Bifrost pod, then restarts all Bifrost pods via a Deployment rolling update. Bifrost pods keep config in memory; writing through a stale pod can delete keys.

## Flow

1. Check the persisted phase and hash. An active run returns `409`; an unchanged hash in `idle` returns `200 { unchanged: true }` without writes or restarts.
2. Require a complete Deployment rollout, the desired number of Ready pods and no pod from before the last write. Save `syncing` in the state ConfigMap using its `resourceVersion` as an optimistic lock.
3. Write providers, keys, stale-provider deletions and virtual-key access through one pod's IP.
4. Save `restarting`, patch `kubectl.kubernetes.io/restartedAt` and wait for the rolling update. Kubernetes controls the pace.
5. Finish as `ok` or `failed`. Update `lastSyncedHash` only after successful writes and rollout.

There is no read-back verification or rollback. Partial write failures still restart the pods so they load the same database state; the run ends `failed` and the caller can retry once the pods are ready.

On startup, interrupted writes become `failed` and trigger a restart. An interrupted rollout resumes with the persisted annotation value, without starting a second rollout. Failed state writes terminate the process so startup recovery can continue.

## API

Calls except `/healthz` require `Authorization: Bearer <BIFROST_SYNC_TOKEN>`. Bodies contain clear-text provider keys and are not logged.

- `POST /v1/syncs`: `{ contentHash, providers }`. Returns `202 { runId }`, `200 { unchanged: true }`, `409` for unmet preconditions or `422` for invalid data. An empty provider list removes all managed providers; the Admin UI should request confirmation.
- `GET /v1/status`: `phase`, `run`, `lastRun`, `lastSyncedHash`.
- `GET /healthz`: process health, no token.
- `GET /metrics`: persisted phase and last-success timestamp.

The caller supplies a stable hash of the complete desired config, including credentials. Hash comparison uses the last successful sync, not a live database read; manual Bifrost changes are not detected.

## Kubernetes

Run one service replica with `strategy: Recreate`: a second process would mistake an active sync for interrupted writes. Set `enableServiceLinks: false` and `NODE_EXTRA_CA_CERTS=/var/run/secrets/kubernetes.io/serviceaccount/ca.crt`.

Pre-create the state ConfigMap. The service account needs these permissions in the Bifrost namespace:

| Resource      | Verbs       | Restriction                                          |
| ------------- | ----------- | ---------------------------------------------------- |
| `pods`        | get, list   | selector must identify the Bifrost Deployment's pods |
| `deployments` | get, patch  | Bifrost Deployment via `resourceNames`               |
| `configmaps`  | get, update | state ConfigMap via `resourceNames`                  |

No pod eviction or PodDisruptionBudget is required by the service. Deployment patch permission covers the whole template; Kubernetes RBAC cannot restrict it to the restart annotation.

If a restart patch fails or a rollout hangs, pods from before the writes block further syncs even if Ready. Fix the cause and run `kubectl rollout restart deployment/<bifrost> -n <namespace>`; replacing all stale pods lifts the block.

Bifrost readiness must reflect its ability to load the config. The service trusts Kubernetes readiness and does not detect a pod that reports Ready but cannot decrypt credentials. Rolling restarts can cut requests exceeding the Deployment's termination grace period.

## Configuration

| Variable                                                  | Default                                         | Meaning                              |
| --------------------------------------------------------- | ----------------------------------------------- | ------------------------------------ |
| `BIFROST_SYNC_TOKEN`                                      | required, min. 16 chars                         | Bearer token                         |
| `BIFROST_ADMIN_USERNAME`, `BIFROST_ADMIN_PASSWORD`        | required                                        | Bifrost admin credentials            |
| `DEPLOYMENT_NAME`, `POD_SELECTOR`                         | required                                        | Bifrost Deployment and pod selector  |
| `POD_PORT`                                                | `8080`                                          | Bifrost port on pod IPs              |
| `NAMESPACE`, `STATE_CONFIGMAP`                            | service-account namespace, `bifrost-sync-state` | State location                       |
| `ROLLOUT_TIMEOUT_MS`, `POLL_MS`, `RESTART_RETRY_DELAY_MS` | `600000`, `2000`, `2000`                        | Rollout deadline and retry intervals |
| `PORT`, `HOST`, `LOG_LEVEL`                               | `8080`, `0.0.0.0`, `info`                       | HTTP and logging settings            |

Restart patches retry up to three times on network errors, `429` and `5xx`, reusing the same annotation value. Replica count comes from the Deployment. Use `POD_PORT`, not `BIFROST_PORT`, which Kubernetes service links may populate with a `tcp://…` URL.

There is no Compose integration or Admin caller in this PR. Without `BIFROST_SYNC_URL`, telli-admin uses the existing direct-write path; multiple Bifrost instances outside Kubernetes are not supported.
