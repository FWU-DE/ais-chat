# Admin App

This is the admin application for the ais-chat monorepo.
It is a Next.js app with TypeScript, set up similarly to the AIS.chat app.
It enables admins to configure ais-chat-api and ais-chat-app.

## Bifrost sync

With `BIFROST_SYNC_URL` and `BIFROST_SYNC_TOKEN` set, use **Mit Bifrost synchronisieren** on the **Bifrost-Synchronisierung** page to apply the desired configuration. The navigation icon marks a difference from the last successful sync or a failed run that needs retrying. The comparison does not read back Bifrost and is unknown after a sync-service restart. Without the URL, the app writes directly to Bifrost after each change.

The admin server sends the desired configuration to `POST /v1/syncs/check`; the sync service computes and compares the hash without writing to Bifrost.

Both Docker Compose setups use `bifrost-sync` by default. For local development, `pnpm dev:admin` reads the URL and token from `.env.development`. If you override the Compose port or token, update the corresponding values in `apps/admin/.env.local`. To use direct sync locally, set `BIFROST_SYNC_URL=` in that file.

See the [sync service README](../../services/bifrost-sync/README.md) for rollout and recovery instructions.

For Kubernetes authentication, set `BIFROST_SYNC_TOKEN_FILE` to the projected ServiceAccount token with audience `bifrost-sync`; the admin rereads it per request without falling back to `BIFROST_SYNC_TOKEN`. See the service README for RBAC and rollout configuration.
