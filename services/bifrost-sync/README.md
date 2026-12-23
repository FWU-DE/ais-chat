# bifrost-sync

The admin app uses the Bifrost sync service when `BIFROST_SYNC_URL` is set. The service writes through one Bifrost instance. Multi-pod deployments then restart via a rolling update; a successful sync needs no restart if the sole ready pod is still the writer and the Deployment wants one replica. Bifrost pods keep config in memory; writing through a stale pod can delete keys.

## Flow

1. Check the in-memory phase and compute a hash of the submitted config. A pending or active run returns `409`; an unchanged hash in `idle` returns `200 { unchanged: true }` without writes or restarts.
2. Require a complete Deployment rollout and the desired number of Ready pods before entering `syncing`.
3. Write providers, keys, stale-provider deletions and virtual-key access through one pod's IP.
4. If writes succeeded and the same Ready writer is still the sole pod in a complete single-replica Deployment, skip the restart. Otherwise enter `restarting`, patch `kubectl.kubernetes.io/restartedAt` and wait for the rolling update. Local mode skips the restart.
5. Finish as `ok` or `failed`. Update `lastSyncedHash` only after successful writes and any required rollout. A failed sync can be retried with the same hash.

There is no read-back verification or rollback. Partial write failures still restart the pods so they load the same database state; the run ends `failed` and the caller can retry once the pods are ready.

Replica checks are not atomic with external scaling. Coordinate scaling with config syncs; a pod created during writes may load an intermediate database state.

On SIGTERM or SIGINT, the service closes the HTTP server and waits for the active sync or rollout. If the process is killed first, there is no automatic recovery. The hash, phase and last run reset on startup.

## API

Calls except `/healthz` require a bearer token authenticated by the selected mode. Bodies contain clear-text provider keys and are not logged.

- `POST /v1/syncs`: `{ providers, restartedAfterRunId? }`. Returns `202 { runId }`, `200 { unchanged: true }`, `409` for unmet preconditions or `422` for invalid data. If the previous rollout failed, `409` includes `rolloutFailureRunId`; send it as `restartedAfterRunId` only after manually restarting Bifrost and waiting for the rollout. An empty list removes all providers from Bifrost; the admin app requires confirmation before sending one.
- `GET /v1/status`: `phase`, `run`, `lastRun` for run progress and sync preconditions.
- `POST /v1/syncs/check`: `{ providers }`. Returns `phase`, `run`, `lastRun` and `configuration` (`unknown`, `synced` or `needs-sync`), without writes or restarts. The service compares the desired configuration with the last successful sync; failed runs need a retry, and active runs or missing sync history return `unknown`. The **Bifrost-Synchronisierung** page uses this endpoint; provider keys and hashes stay out of the browser.
- `GET /healthz`: process health, no token.
- `GET /metrics`: in-memory phase and last-success timestamp for operational checks. No Prometheus scraper is configured. Revisit access before enabling scraping: use a dedicated metrics port restricted by NetworkPolicy so the scraper does not need the sync API token.

The service hashes the complete desired config, including credentials, so key rotation triggers a sync. It compares against the last successful sync in this process; manual Bifrost changes are not detected.

The service and the admin app share the request and status contract via `@ais-chat/api-database/bifrost-provider-sync/contract`.

## Kubernetes

### TokenReview authentication

Set `BIFROST_SYNC_AUTH_MODE=token-review` and `BIFROST_SYNC_ADMIN_SERVICE_ACCOUNT=system:serviceaccount:<namespace>:<name>`. The Kubernetes SDK reviews the caller token with audience `bifrost-sync`; the service checks the authenticated identity and returned audience without a static-token fallback. Invalid callers receive `401`; unavailable reviews receive `503` without upstream details. Reviews abort after five seconds, and callers disconnected during authentication cannot start a sync. Static mode remains the default until deployments switch.

The sync service uses its own in-cluster credentials for TokenReview. Bind a ClusterRole granting `create` on `tokenreviews` in API group `authentication.k8s.io` to its ServiceAccount; this permission is cluster-scoped and separate from the Bifrost namespace rollout permissions. Allow service egress to the Kubernetes API.

Prepare RBAC and project a token with `audience: bifrost-sync` into the admin pod without setting `BIFROST_SYNC_TOKEN_FILE`; both apps still use static authentication. Once compatible images are deployed, coordinate setting that variable in the admin and selecting `token-review` in the service: independent deployments can temporarily interrupt sync with `401` responses. Remove static sync tokens and Secret references after verifying successful syncs and rejection of missing tokens, wrong ServiceAccounts and wrong audiences. Keep the sync service's Bifrost admin credentials.

Authentication infrastructure failures emit a fixed service log event with a timeout category or numeric HTTP status when available; tokens and upstream error details are not logged.

Docker Compose keeps `static` mode with `BIFROST_SYNC_TOKEN`; TokenReview requires Kubernetes mode. The legacy admin write path remains available until prod has migrated to the service.

### Rollout permissions

Run one service replica with `strategy: Recreate`: the in-memory lock does not coordinate multiple processes. The Kubernetes client loads in-cluster credentials and applies the cluster CA only to Kubernetes requests; `NODE_EXTRA_CA_CERTS` is not required.

The service account needs these permissions in the Bifrost namespace:

| Resource      | Verbs      | Restriction                                           |
| ------------- | ---------- | ----------------------------------------------------- |
| `pods`        | get, list  | selected via the Bifrost Deployment's `spec.selector` |
| `deployments` | get, patch | Bifrost Deployment via `resourceNames`                |

No pod eviction or PodDisruptionBudget is required by the service. Deployment patch permission covers the whole template; Kubernetes RBAC cannot restrict it to the restart annotation.

If the rollout fails or the sync service exits mid-sync, fix the cause, run `kubectl rollout restart deployment/<bifrost> -n <namespace>`, and wait for the rollout before retrying. Ready pods may still have stale configuration. The service requires confirmation for the rollout failure it remembers; it cannot detect an interrupted run after restarting.

The rollout wait ends early when Kubernetes reports `Progressing=False` with `ProgressDeadlineExceeded` for the observed Deployment generation; otherwise `ROLLOUT_TIMEOUT_MS` bounds the wait.

Bifrost readiness must reflect its ability to load the config. The service trusts Kubernetes readiness and does not detect a pod that reports Ready but cannot decrypt credentials. Rolling restarts can cut requests exceeding the Deployment's termination grace period.

## Configuration

| Variable                                                  | Default                                | Meaning                                                                                                     |
| --------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `BIFROST_SYNC_TOKEN`                                      | required in static mode, min. 16 chars | Static bearer token                                                                                         |
| `BIFROST_SYNC_AUTH_MODE`                                  | `static`                               | `static` or `token-review`; no fallback between modes                                                       |
| `BIFROST_SYNC_ADMIN_SERVICE_ACCOUNT`                      | required in token-review mode          | Exact permitted identity `system:serviceaccount:<namespace>:<name>`                                         |
| `BIFROST_ADMIN_USERNAME`, `BIFROST_ADMIN_PASSWORD`        | required                               | Bifrost admin credentials                                                                                   |
| `DEPLOYMENT_NAME`                                         | required in Kubernetes mode            | Bifrost Deployment; pod selection comes from its `spec.selector`                                            |
| `POD_PORT`                                                | `8080`                                 | Bifrost port on pod IPs                                                                                     |
| `NAMESPACE`                                               | service-account namespace              | Bifrost Deployment namespace                                                                                |
| `ROLLOUT_TIMEOUT_MS`, `POLL_MS`, `RESTART_RETRY_DELAY_MS` | `600000`, `2000`, `2000`               | Rollout deadline and retry intervals                                                                        |
| `PORT`, `HOST`, `LOG_LEVEL`                               | `8080`, `0.0.0.0`, `info`              | HTTP and logging settings                                                                                   |
| `SYNC_MODE`                                               | auto-detected                          | `kubernetes` or `local`; Kubernetes is detected via `KUBERNETES_SERVICE_HOST` and `KUBERNETES_SERVICE_PORT` |
| `BIFROST_ADMIN_URL`                                       | required in local mode                 | Direct URL of the single Bifrost instance                                                                   |

Restart patches retry up to three times on network errors, `429` and `5xx`, reusing the same annotation value. Replica count comes from the Deployment.

## Local Docker setup

Use Docker Compose for local development. The default stack builds and starts the service alongside Bifrost:

```sh
docker compose -f devops/docker/docker-compose.local.yml up -d --build
```

The service uses `SYNC_MODE=local`, checks Bifrost's `/health` and writes through `BIFROST_ADMIN_URL`. It never restarts containers and needs no Docker socket or state volume.

The service is available at `http://127.0.0.1:8090` (`BIFROST_SYNC_HOST_PORT` overrides the port). The local bearer token defaults to `local-bifrost-sync-token` (`BIFROST_SYNC_TOKEN` overrides it). Submit `{ providers }` to `POST /v1/syncs` and poll `GET /v1/status`. Use only dummy credentials when trying the API; an empty provider list deletes managed providers.

The self-hosted stack (`devops/docker/docker-compose.yml`) pulls the published image and uses the same single-instance mode. Its API is available to containers at `http://bifrost-sync:8080`.

After interrupted writes, retry the desired config once Bifrost is healthy. Local mode addresses one Bifrost instance only; multiple instances outside Kubernetes are not supported.

See the [admin app README](../../apps/admin/README.md#bifrost-sync) for configuration and use.

## Tests

`pnpm --filter @ais-chat/bifrost-sync-service test` runs Docker-free unit tests. Orchestrator tests mock the sync boundary with Vitest; the cluster fake models pod metadata and restarts, not Bifrost's database or HTTP API.

`pnpm --filter @ais-chat/bifrost-sync-service test:integration` requires Docker and starts an isolated Bifrost container through Testcontainers, using the image version and config from local Compose. It checks provider/key writes, persistence after restart, stale-provider deletion and virtual-key access; it does not exercise Kubernetes rollouts or call real LLM providers.
