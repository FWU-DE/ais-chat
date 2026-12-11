# Admin App

This is the admin application for the ais-chat monorepo.
It is a Next.js app with TypeScript, set up similarly to the AIS.chat app.
It enables admins to configure ais-chat-api and ais-chat-app.

## Bifrost sync

With `BIFROST_SYNC_URL` and `BIFROST_SYNC_TOKEN` set, model and provider-key changes are saved in the API database. Use **Mit Bifrost synchronisieren** on the **Provider-Keys** page to apply the configuration. Without the URL, the app writes directly to Bifrost after each change.

Both Docker Compose setups use `bifrost-sync` by default. For local development, `pnpm dev:admin` reads the URL and token from `.env.development`. If you override the Compose port or token, update the corresponding values in `apps/admin/.env.local`. To use direct sync locally, set `BIFROST_SYNC_URL=` in that file.

See the [sync service README](../../services/bifrost-sync/README.md) for rollout and recovery instructions.
