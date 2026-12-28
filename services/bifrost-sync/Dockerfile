# Differs from services/calculator: this service bundles the workspace package
# @ais-chat/api-database (TypeScript sources), so the image is built with `turbo prune` and `tsup`
# like apps/api, not with `pnpm deploy --legacy`.
ARG CI=true

FROM node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
ENV TURBO_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

ENV PNPM_HOME=/usr/local/pnpm
ENV PATH=$PNPM_HOME/bin:$PATH
ENV PNPM_NO_MODIFY_PATH=1
RUN --mount=type=bind,source=package.json,target=/tmp/pnpm-setup/package.json \
    cd /tmp/pnpm-setup && npx get-pnpm@0.1.1

FROM base AS builder-base
ENV PNPM_STORE_DIR=/pnpm/store

FROM builder-base AS pruner
WORKDIR /app
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --filter . --frozen-lockfile --dev --prefer-offline
ARG CI
RUN CI=${CI} pnpm turbo prune @ais-chat/bifrost-sync-service --docker

FROM builder-base AS builder
WORKDIR /app
COPY --from=pruner /app/out/pnpm-lock.yaml .
COPY --from=pruner /app/out/pnpm-workspace.yaml .
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prefer-offline
COPY --from=pruner /app/out/full/ .

# tsup bundles the workspace packages (@ais-chat/*, TypeScript sources) into dist/index.js.
RUN pnpm --filter @ais-chat/bifrost-sync-service build

# Production dependencies only. Bundled workspace packages are dev dependencies of the service.
RUN rm -rf node_modules services/bifrost-sync/node_modules
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --prefer-offline --filter @ais-chat/bifrost-sync-service...

# Distroless runtime image: no shell, package manager or busybox
FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:1999add58ac3e8267655ac284abb7a518edd4bc39c2d41fa77beb50844421661 AS runner

# distroless has no node on PATH; keeps `node` resolvable for exec hooks
ENV PATH=/nodejs/bin:$PATH

WORKDIR /app/services/bifrost-sync

COPY --from=builder --chown=nonroot:nonroot /app/services/bifrost-sync/dist dist
COPY --from=builder --chown=nonroot:nonroot /app/services/bifrost-sync/package.json package.json
COPY --from=builder --chown=nonroot:nonroot /app/services/bifrost-sync/node_modules node_modules
COPY --from=builder --chown=nonroot:nonroot /app/node_modules /app/node_modules

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080

EXPOSE ${PORT}
HEALTHCHECK --timeout=10s --start-period=5s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["dist/index.js"]
