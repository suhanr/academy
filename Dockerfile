# syntax=docker/dockerfile:1
# Production image. Targets:
#   runner (default)  Next.js standalone server, non-root, read-only friendly.
#   tools             full node_modules + Prisma CLI + scripts for one-off jobs
#                     (`npx prisma migrate deploy`, `npm run create-admin`).
# No application env is baked in: everything comes from the container's environment at run time.

ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Prisma's CLI (schema engine, used by `prisma generate` and `migrate deploy`) picks its binary by
# the system OpenSSL version; the slim image has none. The runner does not need it (the generated
# client runs on the pg driver adapter and Node's own TLS).
FROM base AS prisma-base
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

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
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# The only path Next writes to at run time; compose mounts a tmpfs here when read_only.
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
