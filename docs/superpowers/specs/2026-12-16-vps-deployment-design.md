# VPS Deployment Design (shared host; replaces the Azure deployment in the LMS design)

Date: 2026-12-16 (revised after the read-only server survey). Supersedes section 7
("Azure infrastructure") of `2026-12-15-lms-platform-design.md`. Everything else in that
design stands.

## Intent and why

The owner (a Bangla speaker, not a developer, near-zero budget) has a Linux VPS that
**already hosts other live sites which must not be touched**. His Azure subscription is a
student offer ($100 credit, 12 months), not a safe home for a paid-course business. He wants:

- The LMS at `https://academy.suhanurrahman.com`, running on that VPS as a **completely
  separate** deployment: its own Linux user, its own containers, its own database, its own
  data, its own deploy key. Nothing shared with the other sites.
- "Push code to GitHub and the site updates by itself."
- Claude able to look after the backend later.

## What the server survey found (2026-12-16, `deploy/preflight.sh`, read-only)

Host `srv1962866`, Ubuntu 26.04 LTS, 2 vCPU, 7.7 GB RAM (about 5.4 GB available, no swap),
96 GB disk (88 GB free), up 8 weeks, a reboot is pending (kernel update; do not reboot as
part of this work). Public IP 200.234.46.56.

- **nginx owns ports 80 and 443** (TLS via Certbot). Existing sites: `banglachoti24.com`
  (PHP-FPM 8.5 as user `bnch`) and `dietexa.digital` (a Docker Next.js app + a Postgres 16
  container, project `dietexa-app`, app published on `127.0.0.1:3000`, runs as root's Docker).
- Also running: MariaDB (127.0.0.1:3306), Redis (127.0.0.1:6379), Monarx malware agent
  (127.0.0.1:65529). **Port 3000 is taken.**
- Docker 29.8 and Compose v5.5 are installed and in use (rootful, root's daemon).
- Existing login users: `bnch`, `dietexa`. No firewall, no fail2ban; root login by
  password over SSH is enabled (not ours to change; see Out of scope).
- Outbound access to GitHub, GHCR, Docker Hub and Let's Encrypt works. Clock is synced.
- DNS: `academy.suhanurrahman.com` already resolves to **Cloudflare** addresses, i.e. the
  domain is on Cloudflare with the proxy on, or at least an AAAA/A record exists there.

## Goals

- Fully isolated stack: cannot read, stop, restart or reconfigure the other sites, and
  they cannot reach ours.
- Push to `main` -> tests -> image built -> deployed -> migrated -> health-checked ->
  automatic rollback if unhealthy. A failed deploy never leaves the LMS down, and never
  affects the other sites.
- HTTPS via the existing nginx; the app container listens only on `127.0.0.1`.
- Nightly database backups with an off-server copy, and a rehearsed restore.
- Real email delivery (verification and password reset must reach inboxes).
- Ops without direct SSH from Claude: status, logs, backup now, rollback, restore, create
  admin, through manual GitHub Actions workflows with a fixed allow-list.
- Groundwork for the video pipeline (storage on this server's disk, ffmpeg in a container).

## Non-goals / anti-goals

- **Do not modify the other sites, their nginx server blocks, their users, their Docker
  stack, MariaDB, Redis, SSH config, firewall, or sysctl.** A deploy that breaks a
  neighbour is a failure even if the LMS works.
- No Kubernetes, no multi-server, no zero-downtime releases (a restart of a few seconds is fine).
- Hardening the whole host (firewall, fail2ban, SSH policy, swap, pending reboot) is not
  part of this plan; it is reported to the owner as advice (see Out of scope).
- The video pipeline, quizzes, live sessions and SSLCommerz are separate plans. CSP is a follow-up.

## Constraints

- Claude's cloud workspace cannot open raw SSH to the VPS. All deploy and ops actions run
  from GitHub Actions, which connects over SSH as the dedicated `academy` user with a
  deploy key. Claude edits repo files and dispatches workflows.
- Single host, single app instance: the in-memory rate limiter stays valid.
- The client IP must be correct for the rate limiter (ruling R16 takes the last
  `x-forwarded-for` entry). Behind Cloudflare and nginx that entry would be Cloudflare's
  edge address unless nginx restores the real client address (see "Client IP").
- Production refuses console mail (ruling R12): `MAIL_TRANSPORT=smtp` and `SMTP_URL` are
  required in the server env file.
- Secrets live only in the server env file (owned by `academy`, mode 600) and GitHub
  Actions secrets, never in git or images. The repo is private.
- Memory budget: the LMS stack must fit in roughly 2 GB (app + db + later transcoding bursts)
  with container memory limits so it cannot starve the neighbours.
- Branches: day-to-day work on `claude/*`; merging to `main` deploys. `main` exists.

## Approaches considered

1. **Dedicated `academy` user running rootless Docker; nginx vhost terminates TLS and
   proxies to `127.0.0.1:<port>` (chosen).** Rootless Docker gives the user its own
   private daemon, networks and volumes, so it can neither see nor touch `dietexa`'s
   containers, and compromise of the LMS containers does not give root. The only change
   to shared software is one new, additive nginx server block (the same pattern the
   dietexa app uses), validated with `nginx -t` and applied with a graceful reload.
2. Rootful Docker, `academy` added to the `docker` group. Simpler, but `docker` group is
   root-equivalent and the same daemon is shared with `dietexa`: not isolated. Rejected.
3. Our own reverse proxy (Caddy) on other ports, or a standalone PaaS panel. Cannot share
   443 on one IP with nginx without extra hops; extra attack surface. Rejected.
4. Native install (Node + Postgres + systemd) under the `academy` user. Avoids Docker but
   makes rollback, reproducible builds and the CI image flow worse. Rejected.
The owner handed the "how" to the builder; approach 1 is the call.

## Design

**Isolation.** A new system user `academy` (no sudo, no password, key-only login, not in any
shared group, home `/home/academy`, data under `/home/academy/app`). Rootless Docker runs
as that user (needs the `uidmap` package and `docker-ce-rootless-extras`, installed
once by root, plus `loginctl enable-linger academy`). Compose project name `academy`.
Containers: `app` (Next.js, non-root, published only to `127.0.0.1:3100`, chosen to avoid 3000),
`db` (PostgreSQL 16, private network, named volume, never published), one-off `migrate`.
Memory limits on each. Docker log rotation on. Nothing binds a public port.

**nginx (one-time, by root, additive).** A new file `academy.suhanurrahman.com` under
`sites-available`/`sites-enabled` containing a server block that proxies to
`127.0.0.1:3100`, plus its own Certbot certificate (`certbot` for that name only). Before
reload: `nginx -t`. If the test fails the script removes only its own file and aborts.
Existing server blocks and certificates are never edited.

**Client IP.** Cloudflare adds `CF-Connecting-IP`. The vhost trusts Cloudflare's published
ranges via `set_real_ip_from` + `real_ip_header CF-Connecting-IP` and forwards
`X-Forwarded-For: $remote_addr` (the restored real client address, replacing any
client-supplied value), so the last entry the app reads is the real client. If the owner
turns the Cloudflare proxy off (DNS-only), the same vhost still works. Verified by an
end-to-end test in the rollout.

**Repo additions:** `Dockerfile` (multi-stage; Next standalone; non-root; a target with the
Prisma CLI for migrations and the admin script), `deploy/docker-compose.yml`,
`deploy/nginx/academy.suhanurrahman.com.conf`, `deploy/bootstrap.sh` (root, one-time,
idempotent, additive-only; refuses to run if the target user, port or vhost already exist
in an unexpected state), `deploy/backup.sh`, `.github/workflows/deploy.yml`,
`.github/workflows/ops.yml`, `docs/deploy-guide-bn.md` (owner guide, Bangla),
`docs/ops-runbook.md`. `deploy/preflight.sh` already exists.

**Deploy workflow:** on push to `main` after the existing test and e2e jobs pass: build and push
`ghcr.io/suhanr/academy:<sha>`; over SSH as `academy`: pre-deploy database dump, pull image,
migrate, restart `app`, poll `/api/health` (extended to also check the database), roll back
to the previous tag on failure. One deploy at a time. Migrations must stay backward compatible
with the previous app version (add before remove) so rollback is safe. The GHCR token on the
server is read-only (`read:packages`), stored in the `academy` user's Docker config.

**Ops workflow** (manual dispatch, allow-list only): status, tail logs, backup now, list
backups, rollback to a tag, restore a backup (confirmation input), create admin (password via
a secret, not a CLI argument).

**Backups:** nightly `pg_dump` (systemd user timer or cron for `academy`), keep 7 daily + 4
weekly under `/home/academy/backups`, plus an encrypted off-server copy to a free external
store (builder proposes; the owner creates the account). The restore is rehearsed in CI and
once on the real box.

**Mail:** a transactional SMTP provider with a free tier, sending from
`no-reply@academy.suhanurrahman.com`, with SPF, DKIM and DMARC records walked through step by
step for the owner's DNS (Cloudflare). Default proposal: Brevo free tier; the builder confirms.

**Pre-deploy code fixes carried in from the foundation review:** `db.ts` and `env.ts` must
not throw at build time without runtime env; `prisma generate` must work in the production
Docker build; `proxy.ts` turning malformed percent-escapes into a 404; pin `@types/node` to
the image's Node major; CI branch filters so push+PR do not double-run; `create-admin`
password not from a CLI argument; e2e web server pins `NODE_ENV=production` and the
dev-setup note is fixed.

**Owner's one-time tasks** (the Bangla guide covers each): make sure the DNS record
`academy.suhanurrahman.com` points at 200.234.46.56 (Cloudflare proxy on is fine, SSL mode
Full (strict)); paste the preflight output (done) and later the bootstrap script as root in the
host's browser terminal; add the GitHub secrets listed in the guide (server host and pinned host key, deploy key, registry token, mail settings);
create the mail-provider account and add its DNS records; create the off-server backup
account; run "create admin" from the ops workflow; set up a free uptime monitor on
`/api/health`; set the repo's default branch to `main`.

## Out of scope: advice to the owner about the host (only with his explicit OK)

The survey shows no firewall, no fail2ban, root SSH with password enabled, no swap, and a
pending reboot. These affect all sites, so this plan will not change them. The guide will
list them as optional follow-ups with exact steps, to be done only if the owner chooses.

## Done means

Phase 1, repo only (no server needed): image builds and runs in CI against a scratch
Postgres, migrations apply, health check and rollback logic pass, dump/restore rehearsed in
CI, the nginx vhost passes `nginx -t` in a throwaway container, shell scripts pass shellcheck.
Phase 2, owner-gated live rollout: bootstrap, secrets, first deploy, restore rehearsal on the
real box, first admin, and a check that `banglachoti24.com` and `dietexa.digital` respond
exactly as before (before/after comparison of status codes and the container list).

## Left to the builder

Exact nginx and compose settings, memory limits, Dockerfile layout, backup retention details,
mail provider confirmation, GHCR token scope, how the ops workflow passes inputs safely,
runbook content, the rootless Docker install details on Ubuntu 26.04 (verify package
availability first), and rehearsing the restore.

## Assumptions to verify at rollout

Rootless Docker installs cleanly on Ubuntu 26.04 and can bind `127.0.0.1:3100`; Certbot can
issue a certificate for the new name through Cloudflare (HTTP-01 through the proxy);
Cloudflare's SSL mode is Full (strict); the owner can edit DNS in Cloudflare; there is no
existing data to migrate (nothing is live yet).

## Revisions after owner review (2026-12-16)

- **Backups are deferred** by the owner until the final deploy (site is under development).
  The backup, restore and pre-deploy-dump parts of this design are not built now; a new plan
  will cover them when he asks.
- **Stronger security was requested**, so the design adds: read-only, capability-dropped,
  no-new-privileges containers and an internal-only database network; an nginx origin lock
  that accepts only Cloudflare addresses plus per-IP rate limits in our own vhost; a
  forced-command deploy key (it can run only `sync`, `deploy`, `ops`, `provision`; never a
  shell); a nonce-based Content-Security-Policy; Dependabot, `npm audit`, Trivy and gitleaks
  in CI; GitHub Actions pinned to commit SHAs; and guide steps for the Cloudflare and GitHub
  settings only the owner can switch on.
- **Videos in a GitHub repository were considered and rejected** for the video plan: regular
  files over 100 MiB are blocked, Git LFS quotas and bandwidth would be consumed by every
  view, history keeps every version forever, and the server would have to proxy the bytes
  anyway. Videos will live on the VPS disk (88 GB free), with Cloudflare R2 (zero egress fees,
  10 GB free) as the upgrade path.
