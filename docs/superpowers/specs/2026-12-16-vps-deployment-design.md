# VPS Deployment Design (replaces the Azure deployment in the LMS design)

Date: 2026-12-16. Supersedes section 7 ("Azure infrastructure") of
`2026-12-15-lms-platform-design.md`. Everything else in that design stands.

## Intent and why

The owner (a Bangla speaker, not a developer, near-zero budget) already pays for a
Linux VPS (a "KVM 2" plan, believed to be about 2 vCPU / 8 GB RAM / 100 GB NVMe, with a
large monthly bandwidth allowance; the builder must read the real figures from the box).
His Azure subscription is a student offer ($100 credit, 12 months, then services stop),
which is not a safe home for a paid-course business. He wants:

- The whole LMS (Phases 1-2 now, later phases as they land) running on his VPS at
  `https://academy.suhanurrahman.com`.
- "Push code to GitHub and the site updates by itself." No manual server work for releases.
- Claude able to look after the backend later.

## Goals

- One-time server setup that the owner can do by pasting one script into the host's
  browser terminal, with a Bangla step-by-step guide.
- Push to `main` -> tests pass -> image built -> deployed -> migrated -> health-checked ->
  automatic rollback if unhealthy. A failed deploy never leaves the site down.
- HTTPS automatically (Let's Encrypt), HSTS, firewall, no database exposed to the internet.
- Nightly database backups with an off-server copy, and a restore procedure that has
  actually been rehearsed.
- Real email delivery (verification and password reset must reach inboxes).
- Ops without SSH from Claude: status, logs, backup-now, rollback, restore through
  GitHub Actions manual workflows.
- Clear groundwork for the video pipeline (storage on the VPS disk, ffmpeg on the VPS).

## Non-goals / anti-goals

- No Kubernetes, no multi-server, no autoscaling, no CDN, no Azure resources.
- No zero-downtime releases (a few seconds of restart is acceptable).
- Not a failure if it is simple. A solution only the builder can operate IS a failure.
- The video pipeline, quizzes, live sessions, SSLCommerz are separate plans. CSP is a
  separate follow-up unless it falls out for free.

## Constraints

- Claude's cloud workspace cannot open raw SSH to the VPS (port 22 outbound is refused
  there). All deploy and ops actions therefore run from GitHub Actions, which connects to
  the VPS with an SSH deploy key. Claude edits files in the repo and triggers workflows.
- Single server: the in-memory rate limiter in `src/lib/rate-limit.ts` stays valid.
  The app must not be reachable except through the reverse proxy, so the last
  `x-forwarded-for` entry (ruling R16) is the real client IP.
- Production refuses console mail (ruling R12): `MAIL_TRANSPORT=smtp` and `SMTP_URL` are
  required in the server's env file.
- Secrets live only in the server env file and GitHub Actions secrets, never in git or images.
- Branches: day-to-day work on `claude/*`; merging to `main` deploys. `main` exists
  (commit 241f721).

## Approaches considered

1. **Build the image in GitHub Actions, push to GHCR, server pulls it (chosen).**
   Server stays small and idle during builds; every release is an immutable, tagged image,
   so rollback = start the previous tag. Needs a registry login on the server.
2. Build on the server after `git pull`. Fewer moving parts but burns the server's 2 vCPUs
   during the build, the site is slow while building, and rollback means rebuilding.
3. A self-hosted PaaS panel (Coolify/Dokploy). Friendly UI but a large extra service and
   attack surface on a small box, and an extra thing the owner and Claude must learn.
The owner handed the "how" to the builder; approach 1 is the call.

## Design

**Server layout** (Docker Compose under `/opt/academy`): `caddy` (80/443, automatic
certificates), `app` (Next.js, no published port, reachable only on the compose network),
`db` (PostgreSQL 16, named volume, not published). A one-off `migrate` service runs
`prisma migrate deploy`. Later plans add a transcoding worker and a video volume.
Docker log rotation on; app and db containers have memory limits; a small swap file.

**Repo additions:** `Dockerfile` (multi-stage; Next standalone output; non-root; a target
that includes the Prisma CLI for migrations and the admin-creation script);
`deploy/docker-compose.yml`, `deploy/Caddyfile`, `deploy/bootstrap.sh` (idempotent server
setup), `deploy/backup.sh`, `.github/workflows/deploy.yml`, `.github/workflows/ops.yml`,
`docs/deploy-guide-bn.md` (owner guide, Bangla), `docs/ops-runbook.md`.

**bootstrap.sh** (run once as root): updates the OS, installs Docker, creates a `deploy`
user with key-only SSH, disables root and password SSH login, enables the firewall
(22, 80, 443 only), fail2ban, unattended security upgrades, swap, creates `/opt/academy`
with a generated random DB password and a `.env` template, and installs the backup timer.

**Deploy workflow:** triggered on push to `main`; runs the existing test and e2e jobs;
builds and pushes `ghcr.io/suhanr/academy:<sha>`; over SSH: takes a pre-deploy database
dump, pulls the image, runs migrations, restarts `app`, polls `/api/health`; on failure
restarts the previous tag and fails the run. Only one deploy runs at a time. Migrations
must be backward compatible with the previous app version (add before remove) so
rollback is safe. `/api/health` is extended to also check the database.

**Ops workflow** (manual dispatch, a fixed allow-list of actions, never arbitrary
commands): status, tail logs, backup now, list backups, rollback to a given tag,
restore a given backup (with a confirmation input), create admin user (password passed
through a secret, not a CLI argument).

**Backups:** nightly `pg_dump` compressed, keep 7 daily + 4 weekly on the server, plus an
encrypted off-server copy to a free external store (builder proposes; owner creates the
account). Restore is tested during the plan, not assumed.

**Mail:** a transactional SMTP provider with a free tier, sending from
`no-reply@academy.suhanurrahman.com`, with SPF, DKIM and DMARC records documented step by
step for the owner's DNS. Builder picks the provider (default proposal: Brevo free tier).

**Pre-deploy code fixes carried in from the foundation review (FIX LATER list):**
`db.ts` and `env.ts` must not throw at build time without runtime env; `prisma generate`
must work in the production Docker build; a `proxy.ts` that turns malformed percent-escapes
into a 404; pin `@types/node` to the Node major used in the image; CI branch filters so
push+PR do not double-run; verify `x-forwarded-for` behind Caddy end to end; the
`create-admin` password must not come from a CLI argument; make the e2e web server pin
`NODE_ENV=production` and fix the dev-setup note.

**Owner's one-time tasks** (guide covers each): point the DNS `A` record for
`academy.suhanurrahman.com` at the VPS IP; paste the bootstrap script in the host's
browser terminal; add four GitHub secrets (host, user, deploy key, registry token); create
the mail-provider account and add its DNS records; create the off-server backup account;
run "create admin" from the ops workflow; set up a free uptime monitor on `/api/health`.

## Left to the builder

Exact Caddy and compose settings, memory limits, Dockerfile layout, backup retention
details, mail provider confirmation, GHCR token scope, how the ops workflow passes
inputs safely, runbook content, and rehearsing the restore.

## Assumptions the builder must verify on the real server

OS is Ubuntu 22.04 or 24.04; the owner has root access through the host's browser
terminal; ports 80 and 443 are open at the host's network layer; the DNS for
`suhanurrahman.com` can be edited by the owner.

## Calls made after the builder check (marked: controller's calls unless noted)

- **Repository is private** (checked). The server cannot fetch raw files from GitHub
  without a token, so the owner pastes `bootstrap.sh` (kept short; it can also be fetched
  with a read-only token). The image is private on GHCR; the server logs in with a
  read-only (`read:packages`) token. Default branch is still the dev branch; the owner
  switches it to `main` in GitHub settings.
- **Bootstrap is non-destructive-first:** it starts with a read-only preflight that prints
  what already runs on the box (listening ports, web servers, containers, control panel,
  OS version, disk and RAM). The owner pastes that output back before the real bootstrap
  runs. Bootstrap refuses to continue if ports 80/443 are in use unless told how to
  proceed. (The owner's answer about whether the box is empty decides the plan: see below.)
- **No lockout:** bootstrap creates the `deploy` user, installs the key, then verifies a
  key login works from a second session before it disables root and password SSH. The
  host's browser terminal is the recovery console and does not depend on sshd.
- **SSH reachability:** GitHub-hosted runners use changing IPs, so port 22 stays open to
  the world, protected by key-only login plus fail2ban. If the host's network firewall
  blocks it, fall back to a different SSH port; the preflight tests this.
- **"Done" is two phases:** (1) repo artifacts, verified without the server: the image
  builds and runs in CI against a scratch Postgres, migrations apply, the health check and
  rollback logic pass, and a dump-and-restore is rehearsed in CI. (2) Owner-gated live
  rollout: preflight, bootstrap, secrets, first deploy, restore rehearsal on the real box,
  first admin. Phase 2 steps are written for the owner in Bangla and each ends with a
  check he can see (a URL that loads, a green workflow).
- **No existing data** to migrate (nothing is live yet); the first deploy starts empty.
