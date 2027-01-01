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
- Storage: named Docker volume `videos`, mounted at `/data/videos` in `app` (`uploads/` originals, `hls/<id>/` encrypted output, `keys/` AES keys). The original is deleted once the encrypted copy exists. Pictures of the media library are in `media/`, files of lessons in `files/`, the encrypted nightly backups in `backups/`. Lesson videos are NOT in the backups. The volume is not touched by a rollback or deploy.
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

- **Deploy** (`deploy.yml`): push to `main` or manual run. One job (environment `production`): build and push the runner and tools images together (`.github/docker-bake.hcl`, tag = full commit SHA), then `sync` and `deploy <ref>`. No tests or checks. The build cache is stored inside the images (`buildcache`, `buildcache-tools` tags), so an unchanged `node_modules` layer is not rebuilt, uploaded or pulled again. The safety net is `remote-deploy.sh`: it health-checks the new version and rolls back automatically; migrations are never reverted. One deploy at a time (`deploy-production`, never cancelled); of several waiting pushes only the newest runs. On another branch it never builds or deploys.
- **Ops** (`ops.yml`): manual, only from `main`, environment `production`, group `ops-production`. Inputs: `action` (`status`, `logs`, `rollback`, `create-admin`, `provision`), `tag`, `lines`, `admin_name`, `admin_email`. Inputs are validated in the workflow and again on the server; they reach steps as env vars, never interpolated into scripts.
- **CI** (`ci.yml`, tests: unit + browser) and **Checks** (`checks.yml`, deploy scripts, image, server scripts, security scan): paused, `workflow_dispatch` only, until the site goes to full production. Run by hand: `gh workflow run ci.yml --ref <branch>` and `gh workflow run checks.yml --ref <branch>`. To turn them back on, add `pull_request:` under `on:` in both files.

First rollout order: merge to `main` first, then run Ops `provision` at once. Ops is only listed once `ops.yml` is on the default branch and runs only from `main`. The image build takes a few minutes, so the first Deploy may reach the server before `provision` is done and fail with `.env is missing (run provision first)`. Nothing changed then (`RESULT: not-changed`): after `provision`, use "Re-run failed jobs".

Nothing gates a deploy except the image build itself (`next build` includes the type check) and the health check on the server. The `security` job in `checks.yml` (Trivy image scan, `npm audit --omit=dev --audit-level=high`, gitleaks) reports only when Checks is run by hand. Ops (`rollback`, `status`, `logs`, `create-admin`, `provision`) does not depend on CI. CI tests that pull from Docker Hub can occasionally flake on anonymous pull limits: re-run the failed jobs.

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
| `SMTP_URL` | provision (optional) | `smtps://resend:API_KEY@smtp.resend.com:465`, special characters URL-encoded; no quote, backslash, backtick or `#`. Unset or empty: `.env` gets `MAIL_TRANSPORT=disabled` and no `SMTP_URL` |
| `MAIL_FROM` | provision (optional) | `Academy <no-reply@academy.suhanurrahman.com>` (this is also the default when unset) |
| `ADMIN_PASSWORD` | create-admin | set just before the run, deleted right after; never a workflow input (inputs are visible in the run page) |

`GITHUB_TOKEN` (automatic) pushes the images in `build`. `provision` rewrites `.env` on the server; the app only reads it at the next deploy (the app container is not restarted by provision). Mail: while the site is under development email is OFF (`SMTP_URL` secret unset, `.env` has `MAIL_TRANSPORT=disabled`). Registration works without mail: the account is created unverified and signed in at once, and unverified accounts may log in for as long as mail is off. Password reset answers that the site cannot send mail yet. Admins created by `create-admin` are verified. Once mail is on, an account that never confirmed its address must do so before its next login (open sessions stay); the link in the "forgot password" mail also confirms it. To turn email on: follow `docs/email-guide-bn.md` (Resend for sending as `academy@suhanurrahman.com`, Cloudflare Email Routing for receiving), add the `SMTP_URL` and `MAIL_FROM` secrets, run Ops `provision`, then redeploy the current release (Ops `rollback` with `tag` = the current SHA from `status`, or the next normal Deploy) because the app only reads `.env` when its container is recreated.

## Two sites behind one setting

The same image serves two sites. `SiteSetting` `site.mode` decides what visitors get: `full` (Shikhi.AI, the video academy; also when the row is missing) or `live` (AI Academy, the live classes). The owner switches in `/admin/settings`; no deploy is needed and no data is removed. An admin can look at the other site alone through the cookie `academy_site`. Both sites use one database: live courses are `Course.kind = LIVE` and never appear in the video catalogue.

If the admin panel cannot be reached, delete the `site.mode` row to go back to Shikhi.AI.

Notices go out by email through the `OutboxMail` table, sent from inside the app with at most 90 letters a day (the free plan of the provider allows 100). While `MAIL_TRANSPORT=disabled` nothing is queued.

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
- Key theft or a modified `~/app`: rotate is not enough, because the thief could have synced scripts that run as `academy`. Rebuild the `academy` user: stop its containers, remove the user and home (this destroys the database and the `videos` volume with the backups in it: first copy the newest backup off the server, see "Backups and restore"), re-run the bootstrap, `provision`, deploy.
- `GHCR_TOKEN`: create a new classic token (`read:packages`), update the secret, run Ops `provision` (it rewrites `.env` and logs in again). Token expiry shows up as a failed pull in Deploy.
- `SMTP_URL`, `MAIL_FROM`: update the secrets (both optional; removing `SMTP_URL` switches email off again), run Ops `provision`, then redeploy so the app reads the new `.env`.
- Admin password: Ops `create-admin` with the email of the existing admin replaces the password, signs out every session and turns two-step login off (the name stays). It is also the way back in when the phone and the recovery codes are both lost. Afterwards pair the phone again on `/admin/security`.
- Backup password: set a new one on `/admin/security` (needs the login password). Files made before that still need the old password; nobody can recover it.

## Two-step login and alerts

Admins turn two-step login on themselves on `/admin/security` (any authenticator app, 8 one-time recovery codes). It is offered, not forced. The same page lists security events, the backups and who changed what. The number in the menu counts unread events of the kinds `FAST_DOWNLOAD`, `TWO_STEP_FAILED`, `RECOVERY_CODE_USED` and `BACKUP_FAILED`.

## Backups and restore

- Made by the app itself (`src/server/backup/`), once a night after 03:00 Bangladesh time, or with the button on `/admin/security`. Nothing is made until the owner has set a backup password there. The last 14 are kept in `/data/videos/backups/`.
- Content: every table of the database as of one moment, plus `media/` and `files/`. Not in it: lesson videos (`hls/`, `keys/`, `uploads/`) and `.env`.
- Encryption: a key pair is derived from the backup password; the server stores only the public half, so neither the server nor a stolen copy of it can open a backup. Without the password a backup is worthless.
- A failed backup shows as an alert on `/admin/security` (`BACKUP_FAILED`) and in the app log; the app tries again after 6 hours. It refuses to start when less than 512 MB would stay free.
- Take a copy off the server regularly: the download link on `/admin/security`.

Restore, as root on the server. The database must be migrated by the same or a newer release than the one that made the backup. On a new server: bootstrap, `provision` and one Deploy first, no `create-admin`. This procedure was tested with a local database, not yet with the containers on the real server.

```
cp <file>.backup /home/academy/restore.backup && chmod 644 /home/academy/restore.backup
su -s /bin/bash - academy
export XDG_RUNTIME_DIR=/run/user/$(id -u)
export DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock
. ~/app/lib.sh && use_image "$(read_state .current-image)"
compose stop app
read -rs BACKUP_PASSWORD; export BACKUP_PASSWORD     # type it, nothing is shown
compose --profile tools run --rm -T --pull never -e BACKUP_PASSWORD -e VIDEO_DIR=/data/videos \
  -v academy_videos:/data/videos -v /home/academy/restore.backup:/restore.backup:ro \
  migrate npx tsx scripts/restore-backup.ts /restore.backup
unset BACKUP_PASSWORD
compose up -d app
rm /home/academy/restore.backup
```

- The script reads the whole file first: a wrong password or a damaged file changes nothing. The database part is one transaction.
- It refuses a database that already holds data. Add `--overwrite` at the end to replace all of it; make a fresh backup first if that database still works.
- Existing files in `media/` and `files/` with other names stay; those in the backup are written over.
- Lesson videos have to be uploaded again if their files are gone. Passwords, two-step login and the backup password are those of the day of the backup. Sign-ins and mailed links are not brought back: everyone signs in again.
- Locally: `BACKUP_PASSWORD='...' npx tsx scripts/restore-backup.ts <file>` with `DATABASE_URL` and `VIDEO_DIR` set.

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
- Backups lie on the same server as the site until someone downloads one, and lesson videos are not in them. A lost server without a downloaded backup is lost data.
- Origin lock: the origin accepts only Cloudflare on HTTPS. Turning the Cloudflare proxy off breaks the site (the lock must be disabled first).
- The vhost listens on IPv4 only. Port 3100 is reachable only on 127.0.0.1.
- Not exercised in CI (first seen at rollout): apt installs, `systemctl daemon-reload`, linger and cgroup v2 delegation on the real systemd, certbot behind Cloudflare (with several ACME accounts), the real `nginx -T` of the shared host, a real sshd, IPv6. Rootless tmpfs uid mapping is also unverified.
- Host hardening (firewall, `fail2ban`, SSH policy, swap, pending reboot) is advice only and not done by us (step 11 of the guide).

## Checks and tests

Run before pushing: `bash deploy/test-docs.sh`, plus the `deploy/test-*.sh` for the part you changed (`test-image.sh`, `test-compose.sh`, `test-nginx.sh`, `test-bootstrap.sh`, `test-remote.sh` need Docker). Scripts must pass `shellcheck`. Before the first real rollout follow the rollout checklist at the end of the plan.
