# Global build args must be declared before the first FROM to be explicit about
# accepted inputs. They still need to be re-declared in each stage that uses them.
ARG APP_VERSION
ARG CI=true

FROM node:26.14.0-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS base
ENV TURBO_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

ENV PNPM_HOME=/usr/local/pnpm
ENV PATH=$PNPM_HOME/bin:$PATH
ENV PNPM_NO_MODIFY_PATH=1
# get-pnpm reads the pnpm version from the packageManager field of the package.json in its working directory
RUN --mount=type=bind,source=package.json,target=/tmp/pnpm-setup/package.json \
    cd /tmp/pnpm-setup && npx get-pnpm@0.1.1

FROM base AS builder-base

# Use a fixed pnpm store dir and mount a docker cache there to speed up installs across builds
ENV PNPM_STORE_DIR=/pnpm/store

FROM builder-base AS pruner

# Set working directory
WORKDIR /app
COPY . .
# pnpm install in order to install turbo in the correct version
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --filter . --frozen-lockfile --dev --prefer-offline

ARG CI
RUN CI=${CI} \
    pnpm turbo prune ais-chat-api --docker

FROM builder-base AS builder
WORKDIR /app

# Git is required for sentry
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Copy lockfile and package.json's of isolated subworkspace
COPY --from=pruner /app/out/pnpm-lock.yaml .
COPY --from=pruner /app/out/pnpm-workspace.yaml .
COPY --from=pruner /app/out/json/ .

# First install the dependencies (as they change less often)
# Use a hoisted node_modules layout so runtime resolution works with our build output:
# - tsup bundles internal workspace packages (e.g. @ais-chat/*) into the API bundle
# - any third‑party deps imported by those bundled packages (e.g. drizzle-orm) must be resolvable
#   from the API's module resolution paths, i.e. /app/node_modules when running in the container
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --shamefully-hoist --prefer-offline

# Copy source code of isolated subworkspace
COPY --from=pruner /app/out/full/ .

# Copy git history, required for sentry to determine release name
COPY .git ./.git

ARG CI
RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN,env=SENTRY_AUTH_TOKEN \
    --mount=type=secret,id=SENTRY_ORG,env=SENTRY_ORG \
    --mount=type=secret,id=SENTRY_PROJECT,env=SENTRY_PROJECT \
    --mount=type=secret,id=SENTRY_URL,env=SENTRY_URL \
    CI=${CI} \
    pnpm build

# Recreate node_modules as production-only
# `pnpm prune --prod` would leave broken symlinks to dev packages in node_modules
RUN rm -rf node_modules
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --shamefully-hoist --prefer-offline

# Distroless runtime image: no shell, package manager or busybox
FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:98f3e55809fbef854a14bbcfc7a83e70906ff818643b60ff1c997a1c9ff49ac9 AS runner

# distroless has no node on PATH; keeps `node` resolvable for exec hooks like preStop
ENV PATH=/nodejs/bin:$PATH

WORKDIR /app

COPY --from=builder --chown=nonroot:nonroot /app/apps/api/dist apps/api
COPY --from=builder --chown=nonroot:nonroot /app/packages/api-database/migrations packages/api-database/migrations
COPY --from=builder --chown=nonroot:nonroot /app/node_modules node_modules

ARG APP_VERSION
ARG PORT=3000

ENV APP_VERSION=${APP_VERSION}
ENV NODE_ENV=production
ENV PORT=${PORT}

EXPOSE ${PORT}

WORKDIR /app/apps/api
HEALTHCHECK --timeout=10s --start-period=5s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["index.cjs"]
