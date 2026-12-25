# Local development setup

## Prerequisites

Node.js 22, npm, PostgreSQL 16 (local install or Docker, see below) and `ffmpeg`/`ffprobe` on the PATH (lesson videos are converted with them; without it uploads end as "failed" and the video tests skip). Uploaded videos go to `.data/videos` unless `VIDEO_DIR` is set.

## 1. Database

Run PostgreSQL and create two databases, one for development and one for tests
(the tests refuse to run against any database whose name does not end in `_test`):

```bash
docker run -d --name academy-db -p 5432:5432 \
  -e POSTGRES_USER=academy -e POSTGRES_PASSWORD=academy -e POSTGRES_DB=academy postgres:16
docker exec academy-db createdb -U academy academy_test
```

## 2. Environment
```bash
cp .env.example .env          # development settings
```

For tests create `.env.test` (gitignored) with the same keys, but
`DATABASE_URL=postgresql://academy:academy@localhost:5432/academy_test`. Leave `NODE_ENV` out of
`.env.test`: Vitest sets it to `test`, and the Playwright web server sets it to `production` itself.

`next build` / `next start` run with `NODE_ENV=production`, which refuses the console mail
transport. For a local production build set `ALLOW_CONSOLE_MAIL=1` (never in real production).
Production itself uses `MAIL_TRANSPORT=smtp`, or `MAIL_TRANSPORT=disabled` until email is set up
(a new account then works at once without a verification email, and password reset says that
email is not available; nothing is sent).

## 3. Run

```bash
npm install
npm run db:migrate            # apply migrations to DATABASE_URL
npm run dev                   # http://localhost:3000
read -rs ADMIN_PASSWORD; export ADMIN_PASSWORD     # type the password; nothing is echoed or saved
npm run create-admin -- "Name" you@example.com        # trainer account
unset ADMIN_PASSWORD
```

The admin password is read from the `ADMIN_PASSWORD` environment variable, never from an argument, so
it is not part of the command line that `ps` shows. A password passed as a third argument is rejected.
Typing it inline (`ADMIN_PASSWORD='...' npm run create-admin ...`) does work, but then the password is
written to your shell history and stays in the terminal scrollback. Use the `read -rs` recipe above
(or start the line with a space where `HISTCONTROL=ignorespace` is set) for anything but a throwaway
local database.

With the console mail transport, verification and reset links appear in the server log.

## 4. Tests

```bash
npm test                      # unit/service tests against the *_test database
npm run test:e2e              # Playwright smoke test: builds the app and serves it on port 3100
```

`test:e2e` needs a browser. In CI it is installed with `npx playwright install --with-deps chromium`.
Where Chromium is already installed, point Playwright at it:
`PLAYWRIGHT_CHROMIUM_PATH=/path/to/chromium npm run test:e2e`.
If port 3100 is taken, set `E2E_PORT`. Failure screenshots go to `test-results/`.
