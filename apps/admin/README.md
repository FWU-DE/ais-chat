# Admin App

This is the admin application for the ais-chat monorepo.
It is a Next.js app with TypeScript, set up similarly to the AIS.chat app.
It enables admins to configure ais-chat-api and ais-chat-app.

## Bifrost sync

With `BIFROST_SYNC_URL` and `BIFROST_SYNC_TOKEN` set, model and provider-key changes are saved in the API database. Use **Mit Bifrost synchronisieren** on the **Provider-Keys** page to apply the configuration. Without the URL, the app writes directly to Bifrost after each change.

The local Docker Compose stack starts `bifrost-sync` by default. To use it with `pnpm dev:admin`, set `BIFROST_SYNC_URL=http://127.0.0.1:8090` and `BIFROST_SYNC_TOKEN=local-bifrost-sync-token` in `apps/admin/.env.local`. If you override the port or token in Compose, use the same values here. The self-hosted Compose stack already configures the admin app to use the service.

See the [sync service README](../../services/bifrost-sync/README.md) for rollout and recovery instructions.
