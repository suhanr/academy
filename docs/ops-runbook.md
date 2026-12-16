# Academy ops runbook (for Claude and operators)

Owner-facing step-by-step guide (Bangla): [deploy-guide-bn.md](deploy-guide-bn.md). Design and server survey: [the spec](superpowers/specs/2026-12-16-vps-deployment-design.md). Plan and rollout checklist: [the plan](superpowers/plans/2026-12-16-vps-deployment.md).

## Architecture

```
Browser --https--> Cloudflare (proxy ON, SSL mode Full (strict), WAF, rate limit on /login /register)
                      |  only Cloudflare ranges are accepted on 443 (origin lock)
                      v
   200.234.46.56:443  shared nginx (root, pre-existing neighbours: banglachoti24.com, dietexa.digital)
                      |  vhost zz-academy.suhanurrahman.com (loads after the neighbours; never default_server)
                      |  real client IP restored from CF-Connecting-IP (Cloudflare ranges only)
                      v
              127.0.0.1:3100  (published by the academy user's rootless Docker)
   +--------------------------------------------------------------+
   | user `academy` (no sudo, login shell /bin/sh, forced command) |
   |   rootless dockerd, compose project `academy` in ~/app:       |
   |   app (Next.js standalone, read-only fs, uid 1000)  <-> db    |
   |   (postgres:16, internal network)   migrate (one-off, tools)  |
   +--------------------------------------------------------------+

GitHub Actions --ssh (ed25519 deploy key, forced command)--> /usr/local/lib/academy/entry.sh
   sync | provision | deploy <image-ref> | ops <action> [arg]   (anything else exits 64)
Images: ghcr.io/suhanr/academy:<commit-sha> (runner) and :<commit-sha>-tools (migrate, create-admin)
```

Root's own Docker (the neighbours' containers) is never touched. Everything of ours runs as `academy` in rootless Docker.

## Lesson videos

- Trainer uploads in the admin portal (course -> lesson -> "Video and quiz"). The browser cuts the file into 4 MiB chunks (nginx allows 5 MB bodies, Cloudflare 100 MB) and `PUT`s them to `/api/admin/videos/<id>/chunk`; max 2 GB per video.
- Storage: named Docker volume `videos`, mounted at `/data/videos` in `app` (`uploads/` originals, `hls/<id>/` encrypted output, `keys/` AES keys). The original is deleted once the encrypted copy exists. The volume is NOT backed up and is not touched by a rollback or deploy.
- Transcoding runs inside the `app` container (`src/instrumentation.ts` starts one loop; one video at a time, `nice 10`, ffmpeg 2 threads, container capped at 1.5 CPU / 1536 MB). A deploy restarts the container; a video that was converting is picked up again from its original.
- Playback: `/api/stream/<videoId>/{index.m3u8,segNNNNN.ts,enc.key}` answers only a signed-in admin or a student enrolled in the lesson's course (404 otherwise). The AES-128 key is served from the database, never from disk. The player shows the viewer's email as a faint moving watermark. This stops casual downloading and sharing of links; it cannot stop screen recording.
- Disk: roughly 0.4-0.7 GB per hour of 720p video. Check `df -h` on the VPS before large uploads; delete a video from the lesson page to free its space (orphaned files are also swept at app start).
- Troubleshooting: a failed conversion shows its reason on the lesson page (admin) with a Retry button; `ops logs` shows `transcodeVideo` errors.

## Scripts (all in `deploy/`)

| File | Runs where | Purpose |
|---|---|---|
| `deploy/bootstrap-root.sh` | server, as root, once (idempotent) | preflight, user `academy`, rootless prerequisites, forced-command key + `entry.sh`, nginx vhost + two snippets, certbot cert. Options `--dry-run`, `--rotate-key`, `--host`. Prints `SSH_KNOWN_HOSTS`, `SSH_HOST` and the private key once. Rolls back every nginx path it touched on failure. |
| `deploy/entry.sh` | server, as the forced command | the only thing the deploy key can run; parses `SSH_ORIGINAL_COMMAND` with whole-string regexes; runs the scripts below with `env -i`. Embedded in the bootstrap (a re-run of the bootstrap is needed after changing it). |
| `deploy/lib.sh` | sourced | constants, `compose()`, state files, lock, health polling, stdin grammar. |
| `deploy/provision.sh` | server, as `academy` | rootless Docker setup, writes `~/app/.env` (mode 600), `docker login ghcr.io`, self-check. Secrets arrive on stdin only. |
| `deploy/remote-deploy.sh` | server, as `academy` | pull if missing, migrate, `up -d app`, health check, automatic rollback, pruning. Ends with `RESULT: <word>`. |
| `deploy/ops.sh` | server, as `academy` | allow-list: `status`, `logs`, `rollback`, `create-admin`. |
| `deploy/preflight.sh` | server, as root, read-only | survey of the shared host (used before the bootstrap). |
| `deploy/docker-compose.yml`, `deploy/env.production.example` | synced to `~/app` | compose file (`app`, `db`, `migrate`) and the `.env` template. |
| `deploy/nginx/` | embedded in the bootstrap | vhost (http-only and full), `cloudflare-realip.conf`, `academy-origin-lock.conf`. |
| `deploy/test-*.sh` | CI and local | tests for each part (see CI). `deploy/test-docs.sh` checks these two documents. |

## Workflows (`.github/workflows/`)

- **Deploy** (`deploy.yml`): push to `main` or manual run. Jobs: `plan` (does the change touch deploy/, Dockerfile, workflows, dependencies or migrations?), `ci` (tests, reusable `ci.yml`), `checks-blocking` / `checks-after` (reusable `checks.yml`), `build` (runner and tools images built in parallel, tag = full commit SHA), `deploy` (environment `production`, `sync`, `deploy <ref>`, advisory public health check). One deploy at a time (`deploy-production`, never cancelled). Fast path: a change that touches none of the deploy machinery deploys as soon as the tests pass and the images are built; `checks.yml` then runs beside the deploy (`checks-after`). Otherwise `checks-blocking` must pass first. On another branch it only runs CI.
- **Ops** (`ops.yml`): manual, only from `main`, environment `production`, group `ops-production`. Inputs: `action` (`status`, `logs`, `rollback`, `create-admin`, `provision`), `tag`, `lines`, `admin_name`, `admin_email`. Inputs are validated in the workflow and again on the server; they reach steps as env vars, never interpolated into scripts.
- **CI** (`ci.yml`, tests: unit + browser) and **Checks** (`checks.yml`, deploy scripts, image, server scripts, security scan): `workflow_dispatch`, pull requests and `workflow_call`. Main-branch runs live inside Deploy as `Deploy / ci` and `Deploy / checks-*`. Dev-branch: `gh workflow run ci.yml --ref <branch>` and `gh workflow run checks.yml --ref <branch>`.

First rollout order: merge to `main` first, then run Ops `provision` at once. Ops is only listed once `ops.yml` is on the default branch and runs only from `main`. CI and build take 10 to 20 minutes, so `provision` normally finishes before the `deploy` job reaches the server. If the first Deploy still fails with `.env is missing (run provision first)`, nothing changed (`RESULT: not-changed`): after `provision`, use "Re-run failed jobs" (not "Re-run all jobs", which repeats CI and build). Merge only when the PR checks are green; main CI runs inside Deploy as `Deploy / ci`.

Tests always gate deploys; the `security` job in `checks.yml` gates them when the change touches the deploy machinery and otherwise reports right after the deploy. It (Trivy image scan, `npm audit --omit=dev --audit-level=high`, gitleaks) can block a deploy when a new HIGH advisory appears. Ops (`rollback`, `status`, `logs`, `create-admin`, `provision`) does not depend on CI. CI tests that pull from Docker Hub can occasionally flake on anonymous pull limits: re-run the failed jobs.

## Cloudflare and the certificate

- First bootstrap: set the `academy` DNS record to DNS only (grey cloud) for the bootstrap and certbot step. Right after the certificate is issued turn the proxy ON again, then set SSL/TLS to Full (strict). Order matters: Full (strict) needs the origin certificate and the origin lock accepts only Cloudflare.
- If issuance fails: check the cloud is grey and port 80 is reachable from outside, then re-run `bash /root/academy-bootstrap.sh`. Re-running is safe (idempotent) but only needed after a failure or for `--rotate-key`. After several failed validations wait an hour.
- Check renewal as root, with the proxy on: `certbot renew --cert-name academy.suhanurrahman.com --dry-run`. If Bot Fight Mode or the WAF blocks it, add a WAF custom rule with action Skip for URI Path starting with `/.well-known/acme-challenge/`.
- Keep these OFF in Cloudflare, they rewrite or cache HTML and break the per-request CSP nonce: Rocket Loader, Web Analytics auto-injection, Email Address Obfuscation (Scrape Shield), and any "Cache Everything" rule on HTML.

## Secrets (GitHub environment `production`, restricted to branch `main`)

| Secret | Used by | Content |
|---|---|---|
| `SSH_HOST` | deploy, ops | `200.234.46.56` (plain host or IPv4) |
| `SSH_PRIVATE_KEY` | deploy, ops | the deploy key printed by the bootstrap (forced-command only) |
| `SSH_KNOWN_HOSTS` | deploy, ops | one line printed by the bootstrap (server ed25519 host key); host checking is strict |
| `GHCR_USER` | provision | GitHub user that owns the token (`suhanr`) |
| `GHCR_TOKEN` | provision | classic PAT with `read:packages` only |
| `SMTP_URL` | provision (optional) | `smtp://LOGIN:KEY@smtp-relay.brevo.com:587`, special characters URL-encoded; no quote, backslash, backtick or `#`. Unset or empty: `.env` gets `MAIL_TRANSPORT=disabled` and no `SMTP_URL` |
| `MAIL_FROM` | provision (optional) | `Academy <no-reply@academy.suhanurrahman.com>` (this is also the default when unset) |
| `ADMIN_PASSWORD` | create-admin | set just before the run, deleted right after; never a workflow input (inputs are visible in the run page) |

`GITHUB_TOKEN` (automatic) pushes the images in `build`. `provision` rewrites `.env` on the server; the app only reads it at the next deploy (the app container is not restarted by provision). Mail: while the site is under development email is OFF (`SMTP_URL` secret unset, `.env` has `MAIL_TRANSPORT=disabled`). Registration then answers "email service is not available" (no account is left behind), password reset stays generic and sends nothing, and admins created by `create-admin` (already verified) log in normally. To turn email on: set up the provider (SPF, DKIM, DMARC for the sub-domain `academy.suhanurrahman.com`, DNS-only records), add the `SMTP_URL` and `MAIL_FROM` secrets, run Ops `provision`, then redeploy the current release (Ops `rollback` with `tag` = the current SHA from `status`, or the next normal Deploy) because the app only reads `.env` when its container is recreated.

## Logs and status

- Ops `status`: containers, current and previous image, local health, releases on the server (short SHA, full tag).
- Ops `logs` with `lines` 1 to 1000: the app log, streamed into the run log. Treat it as data (the workflows wrap server output in `::stop-commands::`).
- Deploy log: the `deploy` job streams the server's output; the last line `RESULT: <word>` (`rolled-back`, `not-changed`, `first-deploy-failed`) drives the annotation.
- Debug shell, as root on the server: `su -s /bin/bash - academy` (academy's login shell is `/bin/sh` so that no rc file runs before the forced command). Rootless Docker needs `XDG_RUNTIME_DIR=/run/user/$(id -u)` and `DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock`.
- nginx and certbot logs live under `/var/log/nginx` and `/var/log/letsencrypt` as usual.

## Rollback drills

- Automatic: `remote-deploy.sh` restarts the previous image when the new one is not healthy within 90 s (exit 1 `rolled-back`; exit 2 `ROLLBACK FAILED`). First deploy: the app is stopped and the database keeps running.
- Manual: Ops `rollback` with `tag` = the commit SHA. A full 40-hex tag is used as given (pulled if missing); a short 7 to 39 hex tag must be the prefix of exactly one release known on the server (`status` lists them), else `RESULT: unknown-tag` or `ambiguous-tag` and nothing changes.
- Implicit: re-running an old successful Deploy run redeploys that SHA (same image tag; the pull happens only if the image is missing on the server).
- Database: migrations are forward-only. A rollback of the image does not undo a migration; keep migrations backward compatible for one release.
- Failed migration (`P3009`, "failed migrations in the target database"): later deploys keep failing at `migrate` and nothing changes on the server. No Ops action covers it. Fix by hand as `academy` (`su -s /bin/bash - academy`): inspect `_prisma_migrations`, then `prisma migrate resolve --rolled-back <name>` (or `--applied`) through the tools image, then redeploy.
- Drill on the real box (rollout checklist item 6): deploy a tag that fails health and confirm the previous version comes back.

## Rotating credentials

- Deploy key: as root run `bash /root/academy-bootstrap.sh --rotate-key` (replaces only the `academy-deploy` line), copy the printed key into `SSH_PRIVATE_KEY`, run Ops `status` to confirm. `SSH_KNOWN_HOSTS` changes only if the server host key changes.
- Key theft or a modified `~/app`: rotate is not enough, because the thief could have synced scripts that run as `academy`. Rebuild the `academy` user: stop its containers, remove the user and home (this destroys the database volume, so restore from backup once backups exist), re-run the bootstrap, `provision`, deploy.
- `GHCR_TOKEN`: create a new classic token (`read:packages`), update the secret, run Ops `provision` (it rewrites `.env` and logs in again). Token expiry shows up as a failed pull in Deploy.
- `SMTP_URL`, `MAIL_FROM`: update the secrets (both optional; removing `SMTP_URL` switches email off again), run Ops `provision`, then redeploy so the app reads the new `.env`.
- Admin password: `create-admin` on an existing email is refused by the app; use the app's own password reset. That needs email on: while mail is disabled there is no reset, so keep the `create-admin` password safe.

## Renewing the Cloudflare IP list

Cloudflare publishes its ranges at https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6. The same list is used twice and must stay identical (`deploy/test-nginx.sh` checks):

1. Edit `deploy/nginx/cloudflare-realip.conf` and `deploy/nginx/academy-origin-lock.conf`, run `bash deploy/test-nginx.sh`.
2. Re-embed both files in `deploy/bootstrap-root.sh` between the `# BEGIN cf-realip` / `# END cf-realip` and `# BEGIN origin-lock` / `# END origin-lock` markers, run `bash deploy/test-bootstrap.sh`.
3. On the server, as root: copy the two new files over `/etc/nginx/snippets/academy-cloudflare-realip.conf` and `/etc/nginx/snippets/academy-origin-lock.conf`, run `nginx -t`, then `nginx -s reload`.
4. Run the new bootstrap with `--dry-run`: it must report nothing to change. The preflight aborts ("exists with content this script did not write") if an installed snippet differs from the embedded copy, so never re-run an old bootstrap after step 3.

Do not let the lock list go stale: a new Cloudflare range that is not in the lock gets its requests dropped.

## Known limits

- Single host, single container, no zero-downtime: a deploy restarts `app` (a few seconds of errors).
- The login and register rate limiter is in memory (per process, reset on restart); the real limit is the Cloudflare rule.
- No backups yet. They are added only when the owner asks at the final deploy; until then a lost database volume is lost data.
- Origin lock: the origin accepts only Cloudflare on HTTPS. Turning the Cloudflare proxy off breaks the site (the lock must be disabled first).
- The vhost listens on IPv4 only. Port 3100 is reachable only on 127.0.0.1.
- Not exercised in CI (first seen at rollout): apt installs, `systemctl daemon-reload`, linger and cgroup v2 delegation on the real systemd, certbot behind Cloudflare (with several ACME accounts), the real `nginx -T` of the shared host, a real sshd, IPv6. Rootless tmpfs uid mapping is also unverified.
- Host hardening (firewall, `fail2ban`, SSH policy, swap, pending reboot) is advice only and not done by us (step 11 of the guide).

## Checks and tests

Run before pushing: `bash deploy/test-docs.sh`, plus the `deploy/test-*.sh` for the part you changed (`test-image.sh`, `test-compose.sh`, `test-nginx.sh`, `test-bootstrap.sh`, `test-remote.sh` need Docker). Scripts must pass `shellcheck`. Before the first real rollout follow the rollout checklist at the end of the plan.
