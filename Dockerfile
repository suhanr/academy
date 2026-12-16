# syntax=docker/dockerfile:1
# Production image. Targets:
#   runner (default)  Next.js standalone server, non-root, read-only friendly.
#   tools             full node_modules + Prisma CLI + scripts for one-off jobs
#                     (`npx prisma migrate deploy`, `npm run create-admin`).
# No application env is baked in: everything comes from the container's environment at run time.

# Pinned by digest (multi-arch index); Dependabot (docker ecosystem) proposes new digests.
ARG NODE_IMAGE=node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070

FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Debian security fixes published since the pinned base image was built (Trivy in CI fails the
# build on fixable HIGH/CRITICAL findings, so this keeps a digest-pinned base from going stale).
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# Prisma's CLI (schema engine, used by `prisma generate` and `migrate deploy`) picks its binary by
# the system OpenSSL version; the slim image has none. The runner does not need it (the generated
# client runs on the pg driver adapter and Node's own TLS).
FROM base AS prisma-base
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
# The npm bundled with the pinned base image carries packages with known HIGH advisories; the
# `tools` image keeps npm (it runs `npx prisma` and `npm run`), so it gets a newer one. Bump
# deliberately; Trivy in CI shows when this goes stale. The optional extra CA is as for `deps`.
ARG NPM_VERSION=11.21.3
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi; \
    npm install -g --no-audit --no-fund "npm@${NPM_VERSION}" \
    && npm cache clean --force

# All dependencies (dev included); `postinstall` runs `prisma generate`, so the schema and the
# Prisma config must be present. An optional extra CA (BuildKit secret `build_ca`) is only for
# builders behind a TLS-intercepting proxy; it is mounted for this RUN and never stored.
FROM prisma-base AS deps
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi; \
    npm ci --no-audit --no-fund

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Dummy values exist only for this RUN (env.ts validates at module load during `next build`);
# they contain "build-time-dummy" so deploy/test-image.sh can prove none reach the image.
RUN DATABASE_URL="postgresql://build:build@build-time-dummy.invalid:5432/build" \
    APP_URL="http://build-time-dummy.invalid" \
    MAIL_FROM="Build <build@build-time-dummy.invalid>" \
    MAIL_TRANSPORT=console \
    ALLOW_CONSOLE_MAIL=1 \
    npm run build

FROM prisma-base AS tools
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY src ./src
# Files stay root-owned (read-only for the app user).
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

FROM base AS runner
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000
# ffmpeg turns uploaded lesson videos into encrypted HLS (run in-process by the web server's
# transcoder loop, one video at a time). /data/videos is the volume the compose file mounts: the
# directory is created here and owned by the app user so a fresh named volume inherits that.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data/videos && chown node:node /data/videos
# The server only needs `node`; npm, npx and corepack (and the packages bundled with them, which
# scanners flag) have no use at run time.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# The only path Next writes to at run time; compose mounts a tmpfs here when read_only.
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
