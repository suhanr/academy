# VPS Deployment (Shared Host) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything in the repo needed to run the LMS at `https://academy.suhanurrahman.com` on the owner's shared VPS, fully isolated from the other sites there, deploying automatically when `main` changes, with backups, rollback and a Bangla owner guide.

**Architecture:** One container image built in GitHub Actions, pushed to GHCR, pulled by a dedicated unprivileged `academy` user running rootless Docker (compose: `app`, `db`, one-off `migrate`). The server's existing nginx gets one new additive vhost that terminates TLS and proxies to `127.0.0.1:3100`. All deploy and ops actions are GitHub Actions workflows that SSH in as `academy`; Claude never needs shell access. Every script is tested in CI against scratch containers; the live rollout is a separate owner-gated checklist at the end.

**Tech Stack:** Docker (rootless), Docker Compose, nginx, Certbot (webroot), bash (+ shellcheck), GitHub Actions (+ actionlint), PostgreSQL 16, Next.js 16 standalone output, Vitest for the few app-code changes.

**Spec:** `docs/superpowers/specs/2026-12-16-vps-deployment-design.md` (read it first; it holds the server survey and the isolation rules). Base design: `docs/superpowers/specs/2026-12-15-lms-platform-design.md`. Foundation plan (already executed): `docs/superpowers/plans/2026-12-15-foundation-and-courses.md`.

## Global Constraints

- Domain `academy.suhanurrahman.com`; server public IP `200.234.46.56`; host Ubuntu 26.04, 2 vCPU, ~7.7 GB RAM, no swap, nginx owns 80/443.
- **Never modify** the other sites (`banglachoti24.com`, `dietexa.digital`), their nginx server blocks or certificates, users `bnch` and `dietexa`, root's Docker stack (`dietexa-app`), MariaDB, Redis, Monarx, SSH config, firewall or sysctl. Scripts are additive-only and abort rather than edit anything not theirs.
- Dedicated Linux user `academy`: no sudo, no password, key-only login, rootless Docker, compose project name `academy`, home `/home/academy`, app dir `/home/academy/app`, backups `/home/academy/backups`.
- App container listens on host `127.0.0.1:3100` (container port 3000). Port 3000 is taken by dietexa. Postgres is never published.
- Image: `ghcr.io/suhanr/academy:<git sha>`; the repo is private; the server pulls with a read-only token.
- Production env: `MAIL_TRANSPORT=smtp` with `SMTP_URL` (console mail is refused in production, ruling R12); `APP_URL=https://academy.suhanurrahman.com`; `NODE_ENV=production`.
- Client IP: the app reads the LAST `x-forwarded-for` entry (ruling R16); nginx must set `X-Forwarded-For` to the restored real client address only (never append a client-supplied value).
- Migrations must stay backward compatible with the previous app version (add before remove).
- Secrets only in GitHub environment `production` secrets and the server's `.env` (mode 600, owned by `academy`); never in git or image layers.
- Memory budget for the whole LMS stack about 2 GB with container limits.
- Budget: no paid services. Branches: work on `claude/loving-fermat-8d5ffl`, commit after every task; `main` deploys.
- UI text and the owner guide: guide in Bangla; scripts, comments and code in English.

## Review Focus

Failure modes the spec implies but no obvious task test names; each is pinned in the named task.

1. A new image whose health check fails must leave the previous version serving and the job red — Task 10.
2. A client sending a forged `X-Forwarded-For` or `CF-Connecting-IP` from a non-Cloudflare address must not be able to choose its rate-limit identity — Task 7.
3. A URL with a malformed percent-escape (`/courses/%E0%A4%A`) must return 404, not a plain 500 — Task 2.
4. Workflow inputs containing shell metacharacters (`; rm -rf ~`, `$(id)`, newlines) must never reach a shell and the action must be refused — Task 10.
5. Running the root bootstrap twice, or when `nginx -t` already fails, must leave every existing nginx file byte-identical and remove only its own file on failure — Task 8.

---

### Task 1: Health endpoint checks the database and the environment

**Files:**
- Modify: `src/app/api/health/route.ts`, `tests/health.test.ts`

**Interfaces:**
- Consumes: `db` from `@/lib/db`, `env` from `@/lib/env`.
- Produces: `GET /api/health` → `200 {"status":"ok"}` when the environment parses and `SELECT 1` succeeds; `503 {"status":"error"}` otherwise (no error detail in the body). `export const dynamic = "force-dynamic"` stays. Deploy scripts (Task 10) poll this URL.

- [ ] **Step 1: Failing tests** in `tests/health.test.ts`: `returns 200 {status:"ok"} when the database answers`; `returns 503 {status:"error"} and no detail when the query rejects` (mock `db.$queryRaw` to reject with an error whose message contains `secret-host`; assert the body is exactly `{status:"error"}`).
- [ ] **Step 2:** Run `npx vitest run tests/health.test.ts`. Expected: the 503 test FAILS.
- [ ] **Step 3: Implement** `GET(): Promise<NextResponse>`: touch `env` (so a missing/invalid variable fails at the health check, not at the first visitor), run ``await db.$queryRaw`SELECT 1` ``, catch everything and log through `logUnexpected("health", e)` from `src/server/log.ts`.
- [ ] **Step 4:** Run the test file again, then `npm run typecheck && npm run lint`. Expected: PASS, clean.
- [ ] **Step 5: Commit** `make health endpoint check the database`.

---

### Task 2: Malformed URL escapes return 404

**Files:**
- Create: `src/proxy.ts`, `tests/proxy.test.ts`

**Interfaces:**
- Produces: `export function proxy(request: NextRequest): NextResponse` and `export const config = { matcher: [...] }` (all paths except `_next/static`, `_next/image`, `favicon.ico`). Next 16 renamed middleware to `proxy`; confirm the file name and export contract in `node_modules/next/dist/docs` before writing it.

- [ ] **Step 1: Failing tests**: `returns 404 for /courses/%E0%A4%A`; `returns 404 for /%`; `passes through /courses/%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE (valid Bangla) and /courses/hello`; `passes through /api/health`. Build requests with `new NextRequest(new URL(...))`; pass-through means `response.headers.get("x-middleware-next") === "1"` (or `status !== 404`, whichever the installed Next exposes).
- [ ] **Step 2:** Run `npx vitest run tests/proxy.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `proxy`: try `decodeURIComponent(request.nextUrl.pathname)`; on `URIError` return `new NextResponse("Not found", { status: 404 })`; otherwise `NextResponse.next()`.
- [ ] **Step 4:** Run the file, `npm run build` (with the CI env from `.github/workflows/ci.yml`, `ALLOW_CONSOLE_MAIL=1`) and confirm the build output lists the proxy. Then `npm run typecheck && npm run lint && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `return 404 for malformed url escapes`.

---

### Task 3: create-admin takes the password from the environment

**Files:**
- Create: `src/server/auth/admin-cli.ts`, `tests/auth/admin-cli.test.ts`
- Modify: `scripts/create-admin.ts`, `docs/dev-setup.md`

**Interfaces:**
- Produces: `parseCreateAdminInput(argv: string[], env: Record<string, string | undefined>): { ok: true; name: string; email: string; password: string } | { ok: false; message: string }`. Usage becomes `ADMIN_PASSWORD='…' npm run create-admin -- "<name>" <email>`. A third positional argument is rejected with a message telling the operator to use `ADMIN_PASSWORD` (so a password never lands in shell history or `ps`).

- [ ] **Step 1: Failing tests**: `reads the password from ADMIN_PASSWORD`; `rejects a missing ADMIN_PASSWORD`; `rejects a password passed as a third argument and never echoes it in the message`; `rejects a missing name or email`; `rejects extra arguments`.
- [ ] **Step 2:** Run `npx vitest run tests/auth/admin-cli.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the parser (pure, no I/O) and make `scripts/create-admin.ts` use it; update the usage text and `docs/dev-setup.md`. Behaviour of `createAdminUser` is unchanged.
- [ ] **Step 4:** Run the test file, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `read admin password from the environment`.

---

### Task 4: Repository hygiene for production builds

**Files:**
- Modify: `package.json`, `package-lock.json`, `.github/workflows/ci.yml`, `playwright.config.ts`, `docs/dev-setup.md`

**Interfaces:**
- Produces: `ci.yml` also triggers on `workflow_call` (Task 10's deploy workflow reuses it) and only on `push: branches: [main]` plus `pull_request` (no double runs for a branch with an open PR); `@types/node` pinned to `^22`; the Playwright web server pins `NODE_ENV=production`; `docs/dev-setup.md` says to omit `NODE_ENV` from `.env.test`.

- [ ] **Step 1:** Run `npm install -D @types/node@^22`, then `npm run typecheck && npm run lint && npm test`. Expected: all pass (if typecheck breaks on Node 26-only types, fix the offending lines minimally).
- [ ] **Step 2:** Edit `ci.yml` triggers as above, keeping `permissions: contents: read` and the concurrency group; edit `playwright.config.ts` `webServer.env` to include `NODE_ENV: "production"`; edit the doc note.
- [ ] **Step 3:** Run `npm run test:e2e` (with `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium E2E_PORT=3105`; never run `playwright install`). Expected: 6 passed.
- [ ] **Step 4: Commit** `pin node types, narrow ci triggers, pin e2e env`.

---

### Task 5: Production image

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `deploy/test-image.sh`, `deploy/ci.env` (scratch values only, no secrets)
- Modify: `next.config.ts` (`output: "standalone"`)

**Interfaces:**
- Produces: a multi-stage `Dockerfile` with targets `runner` (default; standalone output, non-root user, `EXPOSE 3000`, `CMD ["node","server.js"]`) and `tools` (full `node_modules` plus the Prisma CLI, `prisma/`, `prisma.config.ts`, `scripts/`, `tsx`, so one-off containers can run `npx prisma migrate deploy` and `npm run create-admin`). The build stage sets build-time dummy variables inline (`DATABASE_URL`, `APP_URL`, `MAIL_FROM`, `ALLOW_CONSOLE_MAIL=1`) only for `RUN npm run build`; none persist into the final image. `postinstall: prisma generate` must work in the build stage.
- `deploy/test-image.sh`: builds both targets, starts a scratch `postgres:16` on a private docker network, runs `migrate deploy` from the `tools` image, starts `runner` with production-like env, asserts `/api/health` → 200, `/` → 200, `/courses` → 200 and `/courses/%E0%A4%A` → 404, runs `migrate deploy` a second time (idempotent), runs create-admin from `tools` with `ADMIN_PASSWORD`, asserts the container runs as non-root (`id -u` ≠ 0) and that the image has no `.env` and no `NEXT_PUBLIC` secrets, then tears everything down (trap). Exit 0 only if all hold.

- [ ] **Step 1:** Write `deploy/test-image.sh` with the assertions above. Run it. Expected: FAIL (no Dockerfile).
- [ ] **Step 2: Implement** the `Dockerfile` and `.dockerignore` (exclude `.git`, `node_modules`, `.next`, `.env*`, `tests`, `docs`, `.superpowers`, `test-results`); verify Prisma 7 + `@prisma/adapter-pg` work inside the standalone output (add `outputFileTracingIncludes` in `next.config.ts` if the generated client or its wasm is missing).
- [ ] **Step 3:** Run `bash deploy/test-image.sh`. Expected: `OK` on the last line, exit 0. If no Docker daemon exists in the executor's sandbox, say so in the report and rely on the CI job from Task 11 (do not mark verified without a real run).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test`. Expected: pass.
- [ ] **Step 5: Commit** `add production dockerfile and image test`.

---

### Task 6: Production compose stack

**Files:**
- Create: `deploy/docker-compose.yml`, `deploy/env.production.example`, `deploy/test-compose.sh`

**Interfaces:**
- Consumes: the image from Task 5 via `${APP_IMAGE}` (set by the caller, never in `.env`).
- Produces: compose `name: academy`; services `db` (`postgres:16`, volume `pgdata`, healthcheck, no ports), `migrate` (profile `tools`, image `${TOOLS_IMAGE}`; command `npx prisma migrate deploy`), `app` (`${APP_IMAGE}`, `ports: ["127.0.0.1:3100:3000"]`, `env_file: .env`, `depends_on: db healthy`, `restart: unless-stopped`, memory limit ≤ 768m, `logging` json-file `max-size 10m` `max-file 3`). `env.production.example` lists every variable the stack reads: `POSTGRES_PASSWORD`, `DATABASE_URL`, `APP_URL`, `MAIL_TRANSPORT`, `SMTP_URL`, `MAIL_FROM`, `NODE_ENV`, and optional `BACKUP_PASSPHRASE`, `BACKUP_REMOTE`.
- `deploy/test-compose.sh`: runs `docker compose config --format json` with scratch env and asserts: project name `academy`; exactly one published port, bound to `127.0.0.1:3100`; `db` publishes nothing; `app` and `db` have memory limits and `restart` set; volume names are prefixed by the project; no service uses `network_mode: host`, `privileged`, or mounts the Docker socket.

- [ ] **Step 1:** Write `deploy/test-compose.sh`; run it. Expected: FAIL (compose file missing).
- [ ] **Step 2: Implement** the compose file and the env example; make the tools image reachable (`TOOLS_IMAGE` defaults to `${APP_IMAGE}-tools`; Task 10 pushes both tags).
- [ ] **Step 3:** Run `bash deploy/test-compose.sh`. Expected: `OK`.
- [ ] **Step 4: Commit** `add production compose stack`.

---

### Task 7: nginx vhost with correct client IP

**Files:**
- Create: `deploy/nginx/academy.suhanurrahman.com.http.conf`, `deploy/nginx/academy.suhanurrahman.com.conf`, `deploy/nginx/cloudflare-realip.conf`, `deploy/test-nginx.sh`

**Interfaces:**
- Produces: two vhost templates for server_name `academy.suhanurrahman.com`: the `.http.conf` (port 80 only; serves `/.well-known/acme-challenge/` from `/var/www/certbot-academy`; everything else 404 until TLS exists) and the full `.conf` (80 → 301 to https except the challenge path; 443 with the Certbot certificate at `/etc/letsencrypt/live/academy.suhanurrahman.com/`, TLS ≥ 1.2, `proxy_pass http://127.0.0.1:3100`, `proxy_set_header Host $host`, `X-Forwarded-Proto $scheme`, `X-Forwarded-For $remote_addr`, `client_max_body_size 5m`, sane timeouts). `cloudflare-realip.conf` holds `set_real_ip_from` lines for Cloudflare's published ranges (IPv4+IPv6, with a dated header comment naming the source URLs) and `real_ip_header CF-Connecting-IP;`, included from the full vhost.
- `deploy/test-nginx.sh`: runs an `nginx` container with a throwaway self-signed cert and a stub upstream that echoes the received `X-Forwarded-For`. Asserts: `nginx -t` passes for both templates; a request from an untrusted address carrying forged `X-Forwarded-For: 9.9.9.9` and `CF-Connecting-IP: 8.8.8.8` reaches the upstream with `X-Forwarded-For` equal to the real peer address only; with the test network added to the trusted ranges via an override file, the upstream sees the `CF-Connecting-IP` value as the only entry; the http vhost returns 404 for `/` and serves a file placed under the challenge path; the full vhost redirects http→https.

- [ ] **Step 1:** Write `deploy/test-nginx.sh`; run it. Expected: FAIL (templates missing).
- [ ] **Step 2: Implement** the three files.
- [ ] **Step 3:** Run `bash deploy/test-nginx.sh`. Expected: `OK`.
- [ ] **Step 4: Commit** `add nginx vhost with real client ip handling`.

---

### Task 8: Root bootstrap (one-time, additive-only)

**Files:**
- Create: `deploy/bootstrap-root.sh`, `deploy/test-bootstrap.sh`

**Interfaces:**
- Consumes: the Task 7 templates, embedded inside the script between `# BEGIN vhost-http` / `# END vhost-http`, `# BEGIN vhost-full` / `# END vhost-full`, `# BEGIN cf-realip` / `# END cf-realip` markers (the script must be pasteable into a browser terminal as one heredoc, so it cannot read repo files).
- Produces: `bash bootstrap-root.sh [--dry-run]`. Must run as root. Steps, each idempotent: (1) preflight guards: abort if `nginx -t` already fails, if `certbot` is missing, if port 3100 is in use by something else, or if `/etc/nginx/sites-enabled/academy.suhanurrahman.com` exists with different content; (2) create user `academy` (locked password, home, bash) if absent; (3) install packages `uidmap`, `dbus-user-session` and the Docker rootless extras only if missing, `loginctl enable-linger academy`, ensure subuid/subgid ranges; (4) generate an ed25519 deploy key, install the public half in `~academy/.ssh/authorized_keys` with `no-port-forwarding,no-agent-forwarding,no-X11-forwarding`, print the private half once between clear markers and delete it from disk; (5) install the http-only vhost, `nginx -t`, graceful `nginx -s reload`; (6) `certbot certonly --webroot -w /var/www/certbot-academy -d academy.suhanurrahman.com` (binary overridable with `CERTBOT_BIN` for tests); (7) install the full vhost and cf-realip file, `nginx -t`, reload; (8) on ANY failure after step 5, restore: delete only the files this script created, reload, exit non-zero with a plain message. It never edits, moves or reads any other file under `/etc/nginx`. Prints a final summary and the owner's next steps.
- `deploy/test-bootstrap.sh`: shellcheck passes; the embedded blocks are byte-identical to the Task 7 templates (diff); inside a throwaway `ubuntu` container with `nginx` installed and a stub certbot: first run succeeds and creates exactly the expected files; a second run changes nothing (checksums of all files under `/etc/nginx` and `/home/academy` identical except timestamps); with a deliberately broken `nginx -t` (pre-existing bad file) the script aborts before touching anything; with a stub certbot that fails the script removes only its own vhost and leaves a seeded decoy site config byte-identical.

- [ ] **Step 1:** Write `deploy/test-bootstrap.sh`; run it. Expected: FAIL (script missing).
- [ ] **Step 2: Implement** `deploy/bootstrap-root.sh`.
- [ ] **Step 3:** Run `bash deploy/test-bootstrap.sh`. Expected: `OK`; also run `shellcheck deploy/*.sh`. Expected: no findings.
- [ ] **Step 4: Commit** `add additive root bootstrap script`.

---

### Task 9: Backups and restore

**Files:**
- Create: `deploy/backup.sh`, `deploy/restore.sh`, `deploy/lib.sh`, `deploy/test-backup.sh`

**Interfaces:**
- Produces: `deploy/lib.sh` (sourced by all server scripts): exports `DOCKER_HOST=unix:///run/user/$(id -u)/docker.sock`, `XDG_RUNTIME_DIR=/run/user/$(id -u)`, `APP_DIR` (default `$HOME/app`), `BACKUP_DIR` (default `$HOME/backups`), helper `compose()` wrapping `docker compose -f $APP_DIR/docker-compose.yml --env-file $APP_DIR/.env`. `backup.sh [--pre-deploy]` writes `academy-YYYYmmdd-HHMMSS[-pre].sql.gz` (plus `.gpg` symmetric encryption with `BACKUP_PASSPHRASE` when set) via `pg_dump` in the `db` container, verifies the file is non-empty and decompressible, prunes to 7 daily + 4 weekly (pre-deploy dumps keep the last 5), and when `BACKUP_REMOTE` is set copies the file off-server with `rclone copyto`, otherwise prints a loud warning (never fails the backup). `restore.sh <file>` decrypts if needed, requires the target to be `academy` DB, loads the dump into a fresh database, then swaps; a wrong passphrase or empty dump exits non-zero before touching the live database.
- `deploy/test-backup.sh`: against a scratch Postgres container: seed rows → backup → drop the table → restore → rows back; wrong passphrase fails without modifying the live database; retention pruning keeps the right files for a set of fake dated files; an empty dump is rejected.

- [ ] **Step 1:** Write `deploy/test-backup.sh`; run it. Expected: FAIL.
- [ ] **Step 2: Implement** the three scripts.
- [ ] **Step 3:** Run `bash deploy/test-backup.sh` and `shellcheck deploy/*.sh`. Expected: `OK`, clean.
- [ ] **Step 4: Commit** `add backup and restore scripts`.

---

### Task 10: Deploy, provision and ops workflows

**Files:**
- Create: `deploy/remote-deploy.sh`, `deploy/provision.sh`, `deploy/ops.sh`, `deploy/test-remote.sh`, `.github/workflows/deploy.yml`, `.github/workflows/ops.yml`

**Interfaces:**
- `deploy/remote-deploy.sh <image-ref>` (runs on the server as `academy`, in `$APP_DIR`): `backup.sh --pre-deploy`; read `.current-image`; `compose pull`; `compose run --rm migrate`; `APP_IMAGE=<ref> compose up -d app`; poll `http://127.0.0.1:3100/api/health` up to 90 s; success → rotate `.previous-image`/`.current-image`, exit 0; failure → restart the previous image, poll again, exit 1 (rolled back) or exit 2 (rollback also failed). Migrations are never reverted.
- `deploy/provision.sh` (as `academy`, idempotent): installs rootless Docker (`dockerd-rootless-setuptool.sh install`), enables the user docker service, creates `~/app` and `~/backups`, writes `~/app/.env` from the environment (keeps an existing `POSTGRES_PASSWORD`, generates one first time; mode 600), logs in to `ghcr.io` with the supplied token, installs the nightly backup systemd user timer, runs a self-check (`docker info`, `compose config`).
- `deploy/ops.sh <action> [arg]` with the fixed allow-list `status | logs | backup-now | list-backups | rollback <tag> | restore <filename> | create-admin`. Argument grammar enforced by regex before any use: tags `^[a-f0-9]{7,40}$`, filenames `^academy-[0-9]{8}-[0-9]{6}(-pre)?\.sql\.gz(\.gpg)?$`; `create-admin` reads `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` from stdin lines, not arguments; unknown actions or malformed args exit 64 with no side effects.
- `deploy.yml`: triggers `push` to `main` and `workflow_dispatch`; jobs `ci` (reuses `ci.yml` through `workflow_call`), `build` (buildx, push both `<sha>` runner and `<sha>-tools` tags to GHCR with `GITHUB_TOKEN`), `deploy` (environment `production`, concurrency group `deploy-production` with `cancel-in-progress: false`, copies `deploy/` to `~/app` with `scp`, runs `remote-deploy.sh`, then verifies `https://academy.suhanurrahman.com/api/health` from the runner). SSH uses secrets `SSH_HOST`, `SSH_PRIVATE_KEY` (user fixed to `academy`, host key pinned via a `SSH_KNOWN_HOSTS` secret), `permissions` minimal (`contents: read`, `packages: write` only on `build`).
- `ops.yml`: `workflow_dispatch` with a `choice` input for the action plus validated string inputs; a `provision` action runs `provision.sh` with secrets `GHCR_USER`, `GHCR_TOKEN`, `SMTP_URL`, `MAIL_FROM`, optional `BACKUP_PASSPHRASE`, `BACKUP_REMOTE`; inputs reach the server as stdin, never interpolated into a command line.
- `deploy/test-remote.sh`: using Task 5/6 artefacts and a scratch `$HOME`: a good image deploys and `.current-image` updates; a bad image (valid build with an unreachable `DATABASE_URL`, so health returns 503) makes `remote-deploy.sh` exit 1 within the timeout, the previous image is serving again and `.current-image` is unchanged; `ops.sh` returns 64 and does nothing for `bogus`, for `rollback "; rm -rf ~"`, for `rollback $(id)`, for a restore filename with `../` or a newline, and for a 41-char tag.

- [ ] **Step 1:** Write `deploy/test-remote.sh`; run it. Expected: FAIL.
- [ ] **Step 2: Implement** the three scripts, then the two workflows.
- [ ] **Step 3:** Run `bash deploy/test-remote.sh`, `shellcheck deploy/*.sh` and `actionlint` over `.github/workflows/*.yml` (download the pinned actionlint release in the task if it is not installed). Expected: `OK`, no findings.
- [ ] **Step 4: Commit** `add deploy, provision and ops workflows`.

---

### Task 11: CI runs the deployment checks

**Files:**
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: a new job `deploy-checks` (needs nothing, runs in parallel with `test`) that installs shellcheck and actionlint, then runs `shellcheck deploy/*.sh`, `actionlint`, and `bash deploy/test-compose.sh`, `bash deploy/test-nginx.sh`, `bash deploy/test-bootstrap.sh`, `bash deploy/test-backup.sh`, `bash deploy/test-image.sh`, `bash deploy/test-remote.sh`. The `deploy` job in `deploy.yml` (through `workflow_call` of `ci.yml`) therefore cannot run unless these pass.

- [ ] **Step 1:** Add the job; run `actionlint` locally. Expected: no findings.
- [ ] **Step 2:** Push the branch and read the run (`gh api repos/suhanr/academy/actions/runs?branch=claude/loving-fermat-8d5ffl&per_page=5`, then its jobs). Expected: `deploy-checks` green. If a script only fails in CI, fix the script, not the check.
- [ ] **Step 3: Commit** `run deployment checks in ci`.

---

### Task 12: Owner guide and runbook

**Files:**
- Create: `docs/deploy-guide-bn.md`, `docs/ops-runbook.md`, `deploy/test-docs.sh`

**Interfaces:**
- `docs/deploy-guide-bn.md` is the step-by-step owner guide in simple Bangla, with exact click paths and one "how you know it worked" check per step, in this order: (1) check the Cloudflare record for `academy` (A → `200.234.46.56`, proxy on, SSL mode Full (strict)); (2) create the mail provider account (default Brevo free) and add SPF/DKIM/DMARC DNS records, get `SMTP_URL`; (3) create the GitHub token for GHCR (`read:packages`) and the `production` environment secrets (`SSH_HOST`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `GHCR_USER`, `GHCR_TOKEN`, `SMTP_URL`, `MAIL_FROM`); (4) paste and run `bootstrap-root.sh` as root in the host's browser terminal and copy the printed private key into the secret; (5) run the `ops` workflow action `provision`; (6) merge to `main` and watch the `deploy` run; (7) run `ops` → `create-admin`; (8) set the repo default branch to `main`; (9) free uptime monitor on `/api/health`; (10) optional off-server backup account; (11) optional host-hardening advice (firewall, fail2ban, SSH policy, swap, pending reboot), marked "not done by us, affects all your sites, do only if you want". It also lists what NOT to touch, and what to do if something goes wrong (rollback, restore, where logs are).
- `docs/ops-runbook.md` (English): architecture diagram in text, every script and workflow, secret names, how to read logs, rollback and restore drills, backup retention, how to rotate the deploy key and tokens, how to renew the Cloudflare IP list, known limits (single host, in-memory rate limiter, no zero-downtime).
- `deploy/test-docs.sh`: asserts both files exist; the guide contains a heading for each of the 11 steps in order and every secret name above; every script and workflow referenced in either document exists in the repo; no document contains a string matching a token/secret pattern (`ghp_`, `github_pat_`, `BEGIN OPENSSH PRIVATE KEY`, `smtp://[^ ]+:[^ ]+@` with a real-looking password).

- [ ] **Step 1:** Write `deploy/test-docs.sh`; run it. Expected: FAIL.
- [ ] **Step 2:** Write both documents.
- [ ] **Step 3:** Run `bash deploy/test-docs.sh`. Expected: `OK`. Add it to the `deploy-checks` job in `ci.yml`.
- [ ] **Step 4: Commit** `add owner deployment guide and ops runbook`.

---

## Rollout checklist (owner-gated, run interactively after Tasks 1–12; not a subagent task)

1. Owner confirms the Cloudflare record and SSL mode (guide step 1); Claude re-runs `deploy/preflight.sh` output comparison if anything changed on the server since 2026-12-16.
2. Owner creates mail account and GitHub secrets; Claude supplies the root script to paste; the printed private key goes into `SSH_PRIVATE_KEY`.
3. Run `ops` → `provision`; then merge to `main` and watch the `deploy` run to green.
4. Before/after check on the neighbours: `banglachoti24.com` and `dietexa.digital` return the same status codes as before, `docker ps` as root shows the same two `dietexa-app` containers, `nginx -t` passes, no change to existing `sites-enabled` files (checksums recorded before bootstrap).
5. Smoke on the live site: register with a real inbox, receive the verification mail, create the admin, log in, create a course, enroll a test student, mark an order paid.
6. Rehearse on the real box: `ops` → `backup-now`, then `restore` into the live DB on a test course and confirm; trigger a deliberate bad deploy (a tag that fails health) and confirm rollback.
7. Owner sets the default branch to `main` and the uptime monitor.

## Self-Review Notes

- Spec coverage: isolation (Tasks 5–8, 10), nginx and client IP (7), deploy and rollback (10), backups (9), mail (6, 12), pre-deploy code fixes (1–4), owner guide and runbook (12), Done-means phases 1 and 2 (11 and the rollout checklist). Hardening of the host stays out of scope and only appears as advice in the guide.
- Calls made beyond the spec: deploy assets are copied to the server by `scp` on each deploy; `.env` is written once by `provision` from GitHub secrets; `APP_IMAGE` is passed per invocation; backup encryption is optional symmetric gpg; the off-server copy uses `rclone` and is skipped with a warning when not configured.
- Types and names are consistent across tasks: `compose()`/`lib.sh` (Task 9) is used by Tasks 10; `.current-image`/`.previous-image` and the `<sha>`/`<sha>-tools` tags are defined in Tasks 6 and 10; health endpoint contract (Task 1) is used by Tasks 5 and 10.
- Known risk: rootless Docker on Ubuntu 26.04 and Prisma 7 inside the standalone output are unverified; Tasks 5 and 8 verify them first and the builder reports if an assumption fails.
