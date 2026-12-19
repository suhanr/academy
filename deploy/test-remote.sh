#!/usr/bin/env bash
# Tests the server-side scripts (lib.sh, provision.sh, remote-deploy.sh, ops.sh) for real against
# the local Docker daemon, with a scratch $HOME standing in for /home/academy, the production
# docker-compose.yml (plus a test override that only moves the published port) and the Task 5
# images. Prints OK and exits 0 only if every check holds; removes everything it made on exit.
#
# The scripts run as entry.sh starts them (env -i, /bin/bash <script> <args>), plus the
# ACADEMY_TEST_* seam documented in lib.sh. Host tools that only exist on the real server
# (dockerd-rootless-setuptool.sh, systemctl --user, loginctl) and `docker login` are replaced by
# recording shims; every other docker call goes to the real daemon.
#
# Images: ACADEMY_TEST_RUNNER_IMAGE / ACADEMY_TEST_TOOLS_IMAGE reuse already built Task 5 targets;
# otherwise both are built (BUILD_CA_CERT=/path/to/ca.pem as in deploy/test-image.sh).
#
# Do not run two copies at once: remote-deploy.sh removes old ghcr.io/suhanr/academy:<hex> tags
# from the daemon after each successful deploy, including another copy's test releases.
# shellcheck disable=SC2016  # single-quoted '$(id)', '${HOME}' etc. are deliberate literal attack strings
set -euo pipefail

cd "$(dirname "$0")/.."
REPO="$PWD"

log() { printf '== %s\n' "$*"; }
fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}

for cmd in docker curl flock timeout od sha256sum python3; do
  command -v "$cmd" >/dev/null || fail "$cmd is not installed"
done
for f in lib.sh remote-deploy.sh ops.sh provision.sh docker-compose.yml; do
  [ -f "deploy/$f" ] || fail "deploy/$f is missing"
done
if command -v shellcheck >/dev/null; then
  shellcheck deploy/lib.sh deploy/remote-deploy.sh deploy/ops.sh deploy/provision.sh deploy/test-remote.sh ||
    fail "shellcheck findings"
fi

REAL_DOCKER="$(command -v docker)"
ID="academy-test-$$"
ID2="$ID-first"
SCRATCH="$(mktemp -d)"
H="$SCRATCH/home"
APP="$H/app"
H2="$SCRATCH/home2"
APP2="$H2/app"
SHIMS="$SCRATCH/shims"
STATE="$SCRATCH/shim-state"
OUT="$SCRATCH/out"
ERR="$SCRATCH/err"
BUILT_IMAGES=()
TAGS=()

hex40() { od -An -N20 -tx1 /dev/urandom | tr -d ' \n'; }
REPO_REF="ghcr.io/suhanr/academy"
GOOD="$REPO_REF:$(hex40)"
GOOD2="$REPO_REF:$(hex40)"
GOOD3="$REPO_REF:$(hex40)"
MIGFAIL="$REPO_REF:$(hex40)"
BAD="$REPO_REF:$(hex40)"
BAD2="$REPO_REF:$(hex40)"
MISSING="$REPO_REF:$(hex40)"

remove_project() {
  local label="label=com.docker.compose.project=$1"
  docker ps -aq --filter "$label" | xargs -r docker rm -f >/dev/null 2>&1 || true
  docker volume ls -q --filter "$label" | xargs -r docker volume rm >/dev/null 2>&1 || true
  docker network ls -q --filter "$label" | xargs -r docker network rm >/dev/null 2>&1 || true
}

cleanup() {
  local status=$?
  if [ "$status" -ne 0 ] && { [ -s "$ERR" ] || [ -s "$OUT" ]; }; then
    printf -- '--- stderr of the last script run ---\n' >&2
    cat "$ERR" >&2 || true
    printf -- '--- stdout of the last script run ---\n' >&2
    cat "$OUT" >&2 || true
  fi
  remove_project "$ID"
  remove_project "$ID2"
  local t
  for t in "${TAGS[@]}" "${BUILT_IMAGES[@]}"; do docker image rm "$t" >/dev/null 2>&1 || true; done
  chmod -R u+rwX "$SCRATCH" 2>/dev/null || true
  rm -rf -- "$SCRATCH"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

free_port() {
  local p
  for _ in $(seq 1 50); do
    p=$((31000 + RANDOM % 8000))
    if ! (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then
      printf '%s' "$p"
      return 0
    fi
  done
  return 1
}
PORT="$(free_port)" || fail "no free port"
PORT2="$(free_port)" || fail "no free port"

# --- images ----------------------------------------------------------------------------------
RUNNER="${ACADEMY_TEST_RUNNER_IMAGE:-}"
TOOLS="${ACADEMY_TEST_TOOLS_IMAGE:-}"
if [ -z "$RUNNER" ] || [ -z "$TOOLS" ]; then
  build_args=()
  [ -z "${BUILD_CA_CERT:-}" ] || build_args+=(--secret "id=build_ca,src=$BUILD_CA_CERT")
  RUNNER="$ID-img:runner"
  TOOLS="$ID-img:tools"
  BUILT_IMAGES+=("$RUNNER" "$TOOLS")
  log "building runner and tools targets"
  DOCKER_BUILDKIT=1 docker build "${build_args[@]}" --target runner -t "$RUNNER" . >/dev/null
  DOCKER_BUILDKIT=1 docker build "${build_args[@]}" --target tools -t "$TOOLS" . >/dev/null
fi
docker image inspect "$RUNNER" "$TOOLS" >/dev/null || fail "runner/tools images not found"

log "tagging releases and building the bad release (unreachable DATABASE_URL)"
BAD_IMAGE="$ID-img:bad"
BUILT_IMAGES+=("$BAD_IMAGE")
# Same build, but the server starts with a DATABASE_URL nobody listens on: /api/health answers 503.
DOCKER_BUILDKIT=1 docker build -q -t "$BAD_IMAGE" - >/dev/null <<EOF
FROM $RUNNER
ENTRYPOINT []
CMD ["/bin/sh", "-c", "DATABASE_URL=postgresql://academy:unreachable@127.0.0.1:1/academy exec node server.js"]
EOF
# A tools image whose every command fails: a migration that cannot be applied.
MIGFAIL_TOOLS="$ID-img:migfail-tools"
BUILT_IMAGES+=("$MIGFAIL_TOOLS")
DOCKER_BUILDKIT=1 docker build -q -t "$MIGFAIL_TOOLS" - >/dev/null <<EOF
FROM $TOOLS
ENTRYPOINT ["/bin/sh", "-c", "echo 'simulated migration failure' >&2; exit 1", "--"]
EOF
tag() {
  docker tag "$1" "$2"
  TAGS+=("$2")
}
# remote-deploy.sh removes old release tags after each success; this puts them all back.
ensure_tags() {
  local r
  for r in "$GOOD" "$GOOD2" "$GOOD3"; do
    tag "$RUNNER" "$r"
    tag "$TOOLS" "$r-tools"
  done
  for r in "$BAD" "$BAD2"; do
    tag "$BAD_IMAGE" "$r"
    tag "$TOOLS" "$r-tools"
  done
  tag "$RUNNER" "$MIGFAIL"
  tag "$MIGFAIL_TOOLS" "$MIGFAIL-tools"
}
ensure_tags
present() { docker image inspect "$1" >/dev/null 2>&1; }
docker image inspect "$MISSING" >/dev/null 2>&1 && fail "random tag $MISSING unexpectedly exists"

# --- scratch home, shims ---------------------------------------------------------------------
mkdir -p "$APP" "$APP2" "$SHIMS" "$STATE"
chmod 700 "$H" "$H2"

# What the workflow's `tar -C deploy -c .` | sync does: deploy/ contents land flat in ~/app.
install_app() {
  tar -C "$REPO/deploy" -c . | tar -C "$1" -x
  cat >"$1/docker-compose.test.yml" <<EOF
# Test-only override (never synced): moves the published port so the test cannot collide.
services:
  app:
    ports: !override
      - "127.0.0.1:$2:3000"
EOF
}
install_app "$APP" "$PORT"
install_app "$APP2" "$PORT2"

cat >"$SHIMS/docker" <<EOF
#!/bin/bash
# Records 'docker login' (argv and stdin) instead of contacting the registry. 'docker info' fails
# until the rootless setup shim ran, like a server whose user daemon is not installed yet.
if [ "\${1:-}" = login ]; then
  printf '%s\n' "\$*" >>"$STATE/login.args"
  cat >"$STATE/login.stdin"
  exit 0
fi
if [ "\${1:-}" = info ] && [ ! -e "$STATE/rootless-installed" ]; then
  echo "Cannot connect to the Docker daemon" >&2
  exit 1
fi
exec "$REAL_DOCKER" "\$@"
EOF
cat >"$SHIMS/dockerd-rootless-setuptool.sh" <<EOF
#!/bin/bash
printf '%s\n' "\$*" >>"$STATE/setuptool.log"
touch "$STATE/rootless-installed"
EOF
cat >"$SHIMS/systemctl" <<EOF
#!/bin/bash
printf '%s\n' "\$*" >>"$STATE/systemctl.log"
exit 0
EOF
cat >"$SHIMS/loginctl" <<EOF
#!/bin/bash
cat "$STATE/linger"
EOF
printf 'yes\n' >"$STATE/linger"
# The user's systemd bus: a real unix socket file in a scratch runtime dir.
RUNTIME_DIR="$SCRATCH/run-user"
mkdir -m 700 "$RUNTIME_DIR"
python3 -c 'import socket, sys; socket.socket(socket.AF_UNIX).bind(sys.argv[1])' "$RUNTIME_DIR/bus" ||
  fail "could not create the scratch bus socket"
[ -S "$RUNTIME_DIR/bus" ] || fail "scratch bus is not a socket"
chmod 755 "$SHIMS"/*

printf 'cpu io\n' >"$STATE/cgroup-undelegated"
printf 'cpuset cpu io memory pids\n' >"$STATE/cgroup-delegated"
CGROUP_FILE="$STATE/cgroup-undelegated"
HEALTH_TIMEOUT=""
LOCK_WAIT=""

# Runs ~/app/<script> the way entry.sh does (clean env, /bin/bash, argv words) plus the test seam.
# stdin is passed through. Sets RC; output goes to $OUT / $ERR.
run_in() {
  local home="$1" project="$2" port="$3" script="$4"
  shift 4
  set +e
  script_env "$home" "$project" "$port" /bin/bash "$home/app/$script" "$@" >"$OUT" 2>"$ERR"
  RC=$?
  set -e
}
# env -i plus the test seam, then the command line given.
script_env() {
  local home="$1" project="$2" port="$3"
  shift 3
  local extra=()
  [ -z "$HEALTH_TIMEOUT" ] || extra+=("ACADEMY_TEST_HEALTH_TIMEOUT=$HEALTH_TIMEOUT")
  [ -z "$LOCK_WAIT" ] || extra+=("ACADEMY_TEST_LOCK_WAIT=$LOCK_WAIT")
  [ -z "${DOCKER_HOST:-}" ] || extra+=("DOCKER_HOST=$DOCKER_HOST")
  env -i HOME="$home" USER=academy LOGNAME=academy SHELL=/bin/sh \
    PATH="$SHIMS:/usr/local/bin:/usr/bin:/bin" LANG=C.UTF-8 \
    ACADEMY_TEST_MODE=1 ACADEMY_TEST_PROJECT="$project" ACADEMY_TEST_PORT="$port" \
    ACADEMY_TEST_CGROUP_FILE="$CGROUP_FILE" ACADEMY_TEST_RUNTIME_DIR="$RUNTIME_DIR" \
    ACADEMY_TEST_LINGER_FILE="$SCRATCH/no-linger-file" "${extra[@]}" "$@"
}
# True if the last script run printed $1 (stdout or stderr).
said() { grep -qF -- "$1" "$OUT" "$ERR"; }
run() { run_in "$H" "$ID" "$PORT" "$@"; }
expect_rc() {
  [ "$RC" = "$1" ] || fail "$2: exit $RC, expected $1"
}

health() { curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$1/api/health" || true; }
service_id() {
  docker ps -aq --filter "label=com.docker.compose.project=$1" --filter "label=com.docker.compose.service=$2"
}
app_image() { docker inspect -f '{{.Config.Image}}' "$(service_id "$1" app)"; }
psql_db() {
  docker exec -i "$(service_id "$ID" db)" psql -v ON_ERROR_STOP=1 -U academy -d academy -tA -c "$1"
}
state_of() { if [ -f "$APP/$1" ]; then cat "$APP/$1"; else printf 'absent\n'; fi; }

# Everything ops/provision could change: files under the scratch home (content, mode, size) and the
# project's containers (id, image, state, creation time), volumes and networks.
snapshot() {
  # deploy.log / provision.log are append-only run logs, checked separately.
  (cd "$H" && find . ! -name '*.log' ! -name '*.log.1' -printf '%p %m %s\n' | sort &&
    find . -type f ! -name '*.log' ! -name '*.log.1' -exec sha256sum {} + | sort -k2)
  docker ps -a --filter "label=com.docker.compose.project=$ID" \
    --format '{{.ID}} {{.Image}} {{.State}} {{.CreatedAt}}' | sort
  docker volume ls -q --filter "label=com.docker.compose.project=$ID" | sort
  docker network ls -q --filter "label=com.docker.compose.project=$ID" | sort
  # -A: no "." and "..": the mtime of the parent directory changes when the test writes its own scratch files.
  ls -lA "$STATE"
}

# Compare against an earlier snapshot; on a difference print it, so a flake can be diagnosed from the log.
same_as() {
  local now
  now="$(snapshot)"
  [ "$now" = "$1" ] && return 0
  diff <(printf '%s\n' "$1") <(printf '%s\n' "$now") >&2 || true
  return 1
}

TOKEN="ghp_$(hex40)"
# A literal '$' in the SMTP password, plus '${HOME}' and '$(id)' that must stay literal text.
SMTP_VALUE='smtp://mailer:pa$$w0rd${HOME}$(id)@smtp.example.com:587'
MAIL_FROM_VALUE='Shikhi.AI <no-reply@academy.suhanurrahman.com>'
provision_input() {
  printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nSMTP_URL=%s\nMAIL_FROM=%s\n' "$TOKEN" "$SMTP_VALUE" "$MAIL_FROM_VALUE"
}

# --- provision: stdin grammar ----------------------------------------------------------------
log "provision: malformed or hostile input exits 64 before any change"
before="$(snapshot)"
reject_provision() {
  local what="$1" input="$2"
  shift 2
  run provision.sh "$@" <<<"$input"
  expect_rc 64 "provision with $what"
  same_as "$before" || fail "provision with $what changed something"
}
good_lines="$(provision_input)"
NL=$'\n' CR=$'\r' TAB=$'\t' ESC=$'\e' DQ='"' SQ="'" BS="\\" BT='`'
# good_lines with the first occurrence of $1 replaced by $2 (both taken literally).
subst() { printf '%s' "${good_lines/"$1"/"$2"}"; }
reject_provision "no input" ""
reject_provision "an argument" "$good_lines" extra
reject_provision "a missing key" "$(printf 'GHCR_USER=suhanr\nSMTP_URL=smtp://h:25\nMAIL_FROM=a@b.c\n')"
reject_provision "a missing GHCR_TOKEN even with empty SMTP_URL" "$(printf 'GHCR_USER=suhanr\nSMTP_URL=\n')"
reject_provision "an invalid MAIL_FROM without SMTP_URL" "$(printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nMAIL_FROM=no-at-sign\n' "$TOKEN")"
reject_provision "a quote in MAIL_FROM without SMTP_URL" "$(printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nMAIL_FROM=a@b.c"x\n' "$TOKEN")"
reject_provision "a repeated empty SMTP_URL" "$(printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nSMTP_URL=\nSMTP_URL=\n' "$TOKEN")"
reject_provision "an unknown key" "$good_lines${NL}POSTGRES_PASSWORD=evil"
reject_provision "a repeated key" "$good_lines${NL}MAIL_FROM=x@y.z"
reject_provision "an injected DATABASE_URL line" "$(subst "MAIL_FROM=" "MAIL_FROM=a@b.c${NL}DATABASE_URL=postgresql://evil@x/y${NL}X=")"
reject_provision "a lowercase key" "$(subst GHCR_USER= ghcr_user=)"
reject_provision "a line that is not KEY=value" "$good_lines${NL}rm -rf ~"
reject_provision "a carriage return" "$(subst MAIL_FROM= "MAIL_FROM=x$CR")"
reject_provision "a tab" "$(subst MAIL_FROM= "MAIL_FROM=x$TAB")"
reject_provision "an escape character" "$(subst MAIL_FROM= "MAIL_FROM=${ESC}[31m")"
reject_provision "a double quote" "$(subst MAIL_FROM= "MAIL_FROM=$DQ")"
reject_provision "a single quote" "$(subst MAIL_FROM= "MAIL_FROM=$SQ")"
reject_provision "a backslash" "$(subst SMTP_URL=smtp:// "SMTP_URL=smtp://a$BS")"
reject_provision "a backtick" "$(subst SMTP_URL=smtp:// "SMTP_URL=smtp://${BT}id$BT")"
reject_provision "a '#' (comment)" "$(subst SMTP_URL=smtp:// "SMTP_URL=smtp://a#b")"
reject_provision "a trailing space" "$(subst "MAIL_FROM=Shikhi.AI <no-reply@academy.suhanurrahman.com>" "MAIL_FROM=a@b.c ")"
reject_provision "a leading space" "$(subst MAIL_FROM= "MAIL_FROM= ")"
reject_provision "an empty value" "$(subst GHCR_USER=suhanr GHCR_USER=)"
reject_provision "a hostile GHCR_USER" "$(subst GHCR_USER=suhanr "GHCR_USER=a;id")"
reject_provision "a hostile GHCR_TOKEN" "$(subst GHCR_TOKEN= "GHCR_TOKEN=\$(id)")"
reject_provision "a non-smtp SMTP_URL" "$(subst SMTP_URL=smtp SMTP_URL=http)"
reject_provision "a space in SMTP_URL" "$(subst SMTP_URL=smtp:// "SMTP_URL=smtp://a b")"
reject_provision "oversized input" "$good_lines$NL$(head -c 17000 /dev/zero | tr '\0' 'A')"
[ ! -e "$APP/.env" ] || fail "a rejected provision wrote .env"
[ ! -e "$STATE/login.args" ] || fail "a rejected provision logged in"

log "provision: first run installs rootless Docker, writes .env, logs in with the token on stdin"
run provision.sh < <(provision_input)
expect_rc 0 "first provision"
[ "$(cat "$STATE/setuptool.log")" = install ] ||
  fail "dockerd-rootless-setuptool.sh install was not run exactly once"
grep -qx 'enable docker' <(sed 's/^--user //' "$STATE/systemctl.log") || fail "systemctl --user enable docker not run"
grep -q '^--user ' "$STATE/systemctl.log" || fail "systemctl was not called with --user"
said 'WARNING: cgroup controllers not delegated to this user: memory pids' ||
  fail "missing cgroup delegation was not warned about"
[ "$(cat "$STATE/login.args")" = "login ghcr.io --username suhanr --password-stdin" ] ||
  fail "unexpected docker login arguments: $(cat "$STATE/login.args")"
[ "$(cat "$STATE/login.stdin")" = "$TOKEN" ] || fail "docker login did not get the token on stdin"
grep -rqF "$TOKEN" "$OUT" "$ERR" && fail "provision printed the token"
grep -qF 'pa$$w0rd' "$OUT" "$ERR" && fail "provision printed the SMTP password"
[ "$(stat -c %a "$APP/.env")" = 600 ] || fail ".env mode is not 600"
[ "$(stat -c %a "$APP")" = 700 ] || fail "app dir mode is not 700"
PG_PASS="$(sed -n 's/^POSTGRES_PASSWORD=//p' "$APP/.env")"
[[ $PG_PASS =~ ^[0-9a-f]{48}$ ]] || fail "generated POSTGRES_PASSWORD is not 48 hex characters"
expected_env="$(cat <<EOF
POSTGRES_PASSWORD=$PG_PASS
DATABASE_URL=postgresql://academy:$PG_PASS@db:5432/academy
APP_URL=https://academy.suhanurrahman.com
MAIL_TRANSPORT=smtp
SMTP_URL=smtp://mailer:pa\$\$\$\$w0rd\$\${HOME}\$\$(id)@smtp.example.com:587
MAIL_FROM=$MAIL_FROM_VALUE
NODE_ENV=production
EOF
)"
[ "$(grep -v '^#' "$APP/.env")" = "$expected_env" ] || fail ".env content differs:
$(cat "$APP/.env")"
grep -q 'compose: configuration is valid' "$OUT" || fail "provision did not run the compose self-check"

log "provision: second run keeps POSTGRES_PASSWORD, does not reinstall, no warning when delegated"
CGROUP_FILE="$STATE/cgroup-delegated"
run provision.sh < <(provision_input)
expect_rc 0 "second provision"
[ "$(sed -n 's/^POSTGRES_PASSWORD=//p' "$APP/.env")" = "$PG_PASS" ] || fail "POSTGRES_PASSWORD changed on re-run"
[ "$(grep -c '' "$STATE/setuptool.log")" = 1 ] || fail "rootless setup ran again"
said "WARNING: cgroup" && fail "unexpected cgroup warning with delegated controllers"
grep -q 'POSTGRES_PASSWORD kept' "$OUT" || fail "provision did not report keeping the password"
grep -q 'provision complete' "$APP/provision.log" || fail "provision.log does not record the run"
grep -qF "$TOKEN" "$APP/provision.log" && fail "provision.log contains the token"
[ "$(stat -c %a "$APP/provision.log")" = 600 ] || fail "provision.log mode is not 600"

log "provision: NUL bytes in the input exit 64"
before="$(snapshot)"
printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nSMTP_URL=smtp://h:25\nMAIL_FROM=a\0b@c.d\n' "$TOKEN" >"$SCRATCH/nul1"
printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nSMTP_URL=smtp://h:25\nMAIL_FROM=a@c.d\n\0\n' "$TOKEN" >"$SCRATCH/nul2"
printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nSMTP_URL=smtp://h:25\nMAIL\0_FROM=a@c.d\n' "$TOKEN" >"$SCRATCH/nul3"
for f in nul1 nul2 nul3; do
  run provision.sh <"$SCRATCH/$f"
  expect_rc 64 "provision with a NUL byte ($f)"
done
same_as "$before" || fail "provision with a NUL byte changed something"

log "provision: no linger or no user bus -> exit 1 with what root must do, nothing changed"
printf 'no\n' >"$STATE/linger"
before="$(snapshot)"
run provision.sh < <(provision_input)
expect_rc 1 "provision without linger"
said "loginctl enable-linger " || fail "no actionable linger message"
same_as "$before" || fail "provision without linger changed something"
printf 'yes\n' >"$STATE/linger"
mv "$RUNTIME_DIR/bus" "$RUNTIME_DIR/bus.off"
before="$(snapshot)"
run provision.sh < <(provision_input)
expect_rc 1 "provision without the user bus"
said "$RUNTIME_DIR/bus is missing" || fail "no actionable bus message"
same_as "$before" || fail "provision without the user bus changed something"
mv "$RUNTIME_DIR/bus.off" "$RUNTIME_DIR/bus"

# --- deploys ---------------------------------------------------------------------------------
log "remote-deploy: malformed references exit 64 before any change"
before="$(snapshot)"
for bad_ref in "" "ghcr.io/suhanr/academy:XYZ1234" "ghcr.io/evil/academy:abcdef1" "ghcr.io/suhanr/academy:abc123" \
  "${GOOD}0" "$GOOD-tools" "$GOOD"$'\n' "$GOOD;id" "docker.io/library/alpine:3.20"; do
  run remote-deploy.sh "$bad_ref"
  expect_rc 64 "remote-deploy '$bad_ref'"
done
run remote-deploy.sh "$GOOD" "$GOOD2"
expect_rc 64 "remote-deploy with two arguments"
same_as "$before" || fail "a rejected remote-deploy changed something"

log "remote-deploy: first good release deploys, migrates and records .current-image"
# A fresh server has no postgres image: the deploy must fetch it itself (compose runs with --pull never).
if docker rmi postgres:16 >/dev/null 2>&1; then
  log "removed the local postgres:16 image; the deploy has to pull it"
else
  log "postgres:16 is in use or absent here; not removed"
fi
run remote-deploy.sh "$GOOD"
# Docker Hub's anonymous pull limit (429) can refuse the postgres pull; a refused deploy changes nothing, so retry.
for _ in 1 2 3; do
  if [ "$RC" = 0 ] || ! grep -q '429 Too Many Requests' "$OUT"; then break; fi
  log "Docker Hub answered 429 to the postgres pull; waiting 45 s and retrying"
  sleep 45
  run remote-deploy.sh "$GOOD"
done
expect_rc 0 "deploy of the good release"
[ "$(state_of .current-image)" = "$GOOD" ] || fail ".current-image is not the good release"
[ "$(state_of .previous-image)" = absent ] || fail ".previous-image exists after the first deploy"
[ "$(health "$PORT")" = 200 ] || fail "health is not 200 after the good deploy"
[ "$(app_image "$ID")" = "$GOOD" ] || fail "app does not run the good release"
docker image inspect postgres:16 >/dev/null 2>&1 || fail "the deploy did not make sure the postgres image exists"
MIGRATIONS="$(psql_db 'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL;')"
[ "$MIGRATIONS" -ge 1 ] || fail "no migrations recorded"
ensure_tags

log "the container sees SMTP_URL with literal '\$', '\${HOME}' and '\$(id)', and MAIL_FROM unchanged"
seen="$(cd "$APP" && APP_IMAGE="$GOOD" docker compose --project-directory "$APP" -p "$ID" -f docker-compose.yml \
  --env-file .env --profile tools run --rm -T --no-deps --pull never migrate printenv SMTP_URL MAIL_FROM 2>/dev/null)"
[ "$seen" = "$SMTP_VALUE$NL$MAIL_FROM_VALUE" ] || fail "container sees '$seen', expected '$SMTP_VALUE' and '$MAIL_FROM_VALUE'"

log "provision without SMTP_URL: email disabled, .env mode 600, app healthy with MAIL_TRANSPORT=disabled"
run provision.sh < <(printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nSMTP_URL=\n' "$TOKEN")
expect_rc 0 "provision without SMTP_URL"
grep -q 'mail: DISABLED' "$OUT" || fail "provision did not say that mail is disabled"
[ "$(stat -c %a "$APP/.env")" = 600 ] || fail ".env mode is not 600 without SMTP_URL"
[ "$(sed -n 's/^POSTGRES_PASSWORD=//p' "$APP/.env")" = "$PG_PASS" ] || fail "POSTGRES_PASSWORD changed"
expected_env="$(cat <<ENVEND
POSTGRES_PASSWORD=$PG_PASS
DATABASE_URL=postgresql://academy:$PG_PASS@db:5432/academy
APP_URL=https://academy.suhanurrahman.com
MAIL_TRANSPORT=disabled
MAIL_FROM=$MAIL_FROM_VALUE
NODE_ENV=production
ENVEND
)"
[ "$(grep -v '^#' "$APP/.env")" = "$expected_env" ] || fail "disabled-mail .env content differs:
$(cat "$APP/.env")"
grep -q '^SMTP_URL=' "$APP/.env" && fail "disabled-mail .env still has SMTP_URL"
# Providing only a custom MAIL_FROM keeps mail disabled and uses that sender.
run provision.sh < <(printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\nMAIL_FROM=Site <a@b.example>\n' "$TOKEN")
expect_rc 0 "provision with only MAIL_FROM"
grep -qx 'MAIL_TRANSPORT=disabled' "$APP/.env" || fail "MAIL_TRANSPORT is not disabled with only MAIL_FROM"
grep -qx 'MAIL_FROM=Site <a@b.example>' "$APP/.env" || fail "custom MAIL_FROM not written"
run provision.sh < <(printf 'GHCR_USER=suhanr\nGHCR_TOKEN=%s\n' "$TOKEN")
expect_rc 0 "provision with neither SMTP_URL nor MAIL_FROM"
grep -qx "MAIL_FROM=$MAIL_FROM_VALUE" "$APP/.env" || fail "default MAIL_FROM not written"
# Redeploying the same release recreates the app with the new .env; production env validation must accept it.
run remote-deploy.sh "$GOOD"
expect_rc 0 "redeploy of the good release with mail disabled"
ensure_tags
[ "$(health "$PORT")" = 200 ] || fail "health is not 200 with MAIL_TRANSPORT=disabled"
[ "$(app_image "$ID")" = "$GOOD" ] || fail "app does not run the good release after the redeploy"
seen="$(docker exec "$(service_id "$ID" app)" printenv MAIL_TRANSPORT)"
[ "$seen" = disabled ] || fail "the app container sees MAIL_TRANSPORT='$seen', expected 'disabled'"
docker exec "$(service_id "$ID" app)" printenv SMTP_URL >/dev/null 2>&1 && fail "the app container has SMTP_URL set while mail is disabled"
# Back to the SMTP mode for the rest of the test.
run provision.sh < <(provision_input)
expect_rc 0 "provision with SMTP_URL again"
grep -qx 'MAIL_TRANSPORT=smtp' "$APP/.env" || fail "MAIL_TRANSPORT is not smtp after re-provisioning with SMTP_URL"
run remote-deploy.sh "$GOOD"
expect_rc 0 "redeploy of the good release with smtp"
ensure_tags
[ "$(health "$PORT")" = 200 ] || fail "health is not 200 with MAIL_TRANSPORT=smtp"
[ "$(docker exec "$(service_id "$ID" app)" printenv MAIL_TRANSPORT)" = smtp ] || fail "the app container does not see MAIL_TRANSPORT=smtp"

log "ops: status and logs are read-only"
before="$(snapshot)"
run ops.sh status
expect_rc 0 "ops status"
grep -q "current image:  $GOOD" "$OUT" || fail "status does not show the current image"
grep -q 'local health:   200' "$OUT" || fail "status does not show health 200"
grep -Eq '^app +.*running' "$OUT" || fail "status does not list a running app"
run ops.sh logs
expect_rc 0 "ops logs"
run ops.sh logs 5
expect_rc 0 "ops logs 5"
[ "$(grep -c '' "$OUT")" -le 5 ] || fail "ops logs 5 printed more than 5 lines"
same_as "$before" || fail "status/logs changed something"

log "ops: unknown actions and malformed arguments exit 64 and change nothing"
touch "$H/canary"
before="$(snapshot)"
reject_ops() {
  run ops.sh "$@" </dev/null
  expect_rc 64 "ops $(printf '%q ' "$@")"
  # Refused by ops.sh's own grammar, not only by remote-deploy.sh's second check.
  said 'usage: ops.sh' || fail "ops $(printf '%q ' "$@") was not refused by ops.sh itself"
}
reject_ops
reject_ops bogus
reject_ops ""
reject_ops "status;id"
reject_ops STATUS
reject_ops status extra
reject_ops rollback
reject_ops rollback "; rm -rf ~"
reject_ops rollback '$(id)'
reject_ops rollback "\`id\`"
reject_ops rollback "abcdef1"$'\n'"id"
reject_ops rollback "abcdef1"$'\n'
reject_ops rollback "$(printf 'a%.0s' {1..41})"
reject_ops rollback "abcdef"
reject_ops rollback "ABCDEF1"
reject_ops rollback "${GOOD##*:}" extra
reject_ops rollback "$GOOD"
reject_ops rollback "-abcdef1"
reject_ops logs 0
reject_ops logs 1001
reject_ops logs -5
reject_ops logs abc
reject_ops logs "5;id"
reject_ops logs 5 6
reject_ops create-admin extra
[ -f "$H/canary" ] || fail "canary file in HOME is gone"
same_as "$before" || fail "a rejected ops call changed something"

log "ops create-admin: input only from stdin, validated, creates a real ADMIN row"
admin_input() { printf 'ADMIN_NAME=%s\nADMIN_EMAIL=%s\nADMIN_PASSWORD=%s\n' "$1" "$2" "$3"; }
reject_admin() {
  local what="$1"
  shift
  run ops.sh create-admin <<<"$*"
  expect_rc 64 "create-admin with $what"
}
before="$(snapshot)"
reject_admin "no input" ""
reject_admin "a short password" "$(admin_input 'Admin' 'admin@example.com' 'short12')"
reject_admin "a 73-byte password" "$(admin_input 'Admin' 'admin@example.com' "$(printf 'a%.0s' {1..73})")"
reject_admin "a 25-letter Bangla password (75 bytes)" "$(admin_input 'Admin' 'admin@example.com' "$(printf 'ক%.0s' {1..25})")"
reject_admin "a missing password" "$(printf 'ADMIN_NAME=Admin\nADMIN_EMAIL=admin@example.com\n')"
reject_admin "a hostile email" "$(admin_input 'Admin' 'a@b.com;id' 'long-enough-pw')"
reject_admin "an email with \$()" "$(admin_input 'Admin' "\$(id)@example.com" 'long-enough-pw')"
reject_admin "an email starting with -" "$(admin_input 'Admin' '-x@example.com' 'long-enough-pw')"
reject_admin "a name starting with -" "$(admin_input '--help' 'admin@example.com' 'long-enough-pw')"
reject_admin "a blank name" "$(admin_input '   ' 'admin@example.com' 'long-enough-pw')"
reject_admin "a 101-character name" "$(admin_input "$(printf 'n%.0s' {1..101})" 'admin@example.com' 'long-enough-pw')"
reject_admin "a tab in the password" "$(admin_input 'Admin' 'admin@example.com' $'long-enough\tpw')"
reject_admin "a repeated name" "$(admin_input 'Admin' 'admin@example.com' 'long-enough-pw')"$'\nADMIN_NAME=Other'
reject_admin "an unknown key" "$(admin_input 'Admin' 'admin@example.com' 'long-enough-pw')"$'\nDATABASE_URL=x'
printf 'ADMIN_NAME=Admin\nADMIN_EMAIL=admin@example.com\nADMIN_PASSWORD=long-en\0ough-pw\n' >"$SCRATCH/nul-admin"
run ops.sh create-admin <"$SCRATCH/nul-admin"
expect_rc 64 "create-admin with a NUL byte in the password"
same_as "$before" || fail "a rejected create-admin changed something"

ADMIN_PW='Adm1n $(id) `id` ; pass'
run ops.sh create-admin < <(admin_input 'অ্যাডমিন Test' 'admin@remote-test.example' "$ADMIN_PW")
expect_rc 0 "create-admin"
[ "$(psql_db "SELECT role || ' ' || name FROM \"User\" WHERE email = 'admin@remote-test.example';")" = "ADMIN অ্যাডমিন Test" ] ||
  fail "create-admin did not create the ADMIN row with the Bangla name"
grep -qF "$ADMIN_PW" "$OUT" "$ERR" && fail "create-admin printed the password"
[ "$(docker ps -aq --filter "label=com.docker.compose.project=$ID" --filter "label=com.docker.compose.oneoff=True")" = "" ] ||
  fail "create-admin left a one-off container behind"

log "create-admin waits for the deploy lock (held by the test: gives up after the test wait)"
exec 8>"$APP/.deploy.lock"
flock 8
LOCK_WAIT=2
run ops.sh create-admin < <(admin_input 'Locked Out' 'locked@remote-test.example' 'long-enough-pw')
expect_rc 1 "create-admin while the lock is held"
[ -z "$(psql_db "SELECT id FROM \"User\" WHERE email = 'locked@remote-test.example';")" ] ||
  fail "create-admin created a user without the lock"
flock -u 8
LOCK_WAIT=""

log "remote-deploy: second good release rotates .previous-image"
run remote-deploy.sh "$GOOD2"
expect_rc 0 "deploy of good2"
[ "$(state_of .current-image)" = "$GOOD2" ] || fail ".current-image is not good2"
[ "$(state_of .previous-image)" = "$GOOD" ] || fail ".previous-image is not good"
said 'RESULT: deployed' || fail "no RESULT: deployed line"
grep -q "remote-deploy.sh $GOOD2 finished with exit 0" "$APP/deploy.log" || fail "deploy.log does not record the run"
[ "$(stat -c %a "$APP/deploy.log")" = 600 ] || fail "deploy.log mode is not 600"

log "remote-deploy: a third release removes the first one's images and nothing else"
DECOY_OTHER_REPO="ghcr.io/suhanr/academy-decoy:$(hex40)"
DECOY_NON_HEX="$REPO_REF:latest-decoy"
tag "$RUNNER" "$DECOY_OTHER_REPO"
tag "$RUNNER" "$DECOY_NON_HEX"
ensure_tags
PG_ID="$(docker image inspect -f '{{.Id}}' postgres:16)"
run remote-deploy.sh "$GOOD3"
expect_rc 0 "deploy of good3"
[ "$(state_of .current-image)" = "$GOOD3" ] || fail ".current-image is not good3"
[ "$(state_of .previous-image)" = "$GOOD2" ] || fail ".previous-image is not good2"
for r in "$GOOD" "$GOOD-tools" "$BAD" "$BAD-tools" "$MIGFAIL-tools"; do
  if present "$r"; then fail "$r was not removed after the third deploy"; fi
done
for r in "$GOOD2" "$GOOD2-tools" "$GOOD3" "$GOOD3-tools" "$DECOY_OTHER_REPO" "$DECOY_NON_HEX" "$RUNNER" "$TOOLS" "$BAD_IMAGE"; do
  present "$r" || fail "$r was removed by the third deploy"
done
[ "$(docker image inspect -f '{{.Id}}' postgres:16)" = "$PG_ID" ] || fail "postgres:16 was touched"
[ "$(health "$PORT")" = 200 ] || fail "health is not 200 after good3"
ensure_tags

log "remote-deploy: a release that cannot be pulled changes nothing"
before_files="$(cd "$APP" && cat .current-image .previous-image)"
run remote-deploy.sh "$MISSING"
expect_rc 1 "deploy of an unpullable release"
said 'could not pull' || fail "no pull failure message"
said 'RESULT: not-changed' || fail "no RESULT: not-changed line"
[ "$(cd "$APP" && cat .current-image .previous-image)" = "$before_files" ] || fail "state files changed"
[ "$(app_image "$ID")" = "$GOOD3" ] || fail "app is no longer good3 after a failed pull"

log "remote-deploy: a failing migration leaves the running app untouched -> exit 1"
APP_CONTAINER="$(service_id "$ID" app)"
run remote-deploy.sh "$MIGFAIL"
expect_rc 1 "deploy with a failing migration"
said 'migration failed' || fail "no migration failure message"
said 'RESULT: not-changed' || fail "no RESULT: not-changed line"
[ "$(service_id "$ID" app)" = "$APP_CONTAINER" ] || fail "the app container was replaced"
[ "$(app_image "$ID")" = "$GOOD3" ] || fail "app is no longer good3 after a failed migration"
[ "$(health "$PORT")" = 200 ] || fail "health is not 200 after a failed migration"
[ "$(cd "$APP" && cat .current-image .previous-image)" = "$before_files" ] || fail "state files changed"

log "remote-deploy: lock held -> gives up after the wait with nothing changed; or waits, then deploys"
flock 8
LOCK_WAIT=2
run remote-deploy.sh "$GOOD2"
expect_rc 1 "deploy while the lock is held"
said 'RESULT: not-changed' || fail "no RESULT: not-changed line for the lock timeout"
[ "$(cd "$APP" && cat .current-image .previous-image)" = "$before_files" ] || fail "state files changed"
[ "$(app_image "$ID")" = "$GOOD3" ] || fail "app changed while the lock was held"
LOCK_WAIT=""
(
  run remote-deploy.sh "$GOOD2"
  printf '%s\n' "$RC" >"$SCRATCH/bg.rc"
) &
BG=$!
sleep 4
kill -0 "$BG" 2>/dev/null || fail "the second deploy did not wait for the lock"
said 'waiting up to 900 s' || fail "the waiting deploy did not say it waits"
[ "$(app_image "$ID")" = "$GOOD3" ] || fail "the waiting deploy changed the app before getting the lock"
flock -u 8
wait "$BG"
[ "$(cat "$SCRATCH/bg.rc")" = 0 ] || fail "the waiting deploy exited $(cat "$SCRATCH/bg.rc")"
[ "$(state_of .current-image)" = "$GOOD2" ] || fail ".current-image is not good2 after the waiting deploy"
[ "$(state_of .previous-image)" = "$GOOD3" ] || fail ".previous-image is not good3 after the waiting deploy"
exec 8>&-
ensure_tags

log "remote-deploy: SSH client gone (stdout reader exits) -> the rollback still completes"
HEALTH_TIMEOUT=20
set +e
script_env "$H" "$ID" "$PORT" /bin/bash "$APP/remote-deploy.sh" "$BAD" 2>&1 | head -n 1 >/dev/null
PIPE_RC="${PIPESTATUS[0]}"
set -e
[ "$PIPE_RC" = 1 ] || fail "deploy with a vanished reader exited $PIPE_RC, expected 1"
for _ in $(seq 1 20); do
  grep -q "remote-deploy.sh $BAD finished with exit 1" "$APP/deploy.log" && break
  sleep 0.5
done
grep -q "remote-deploy.sh $BAD finished with exit 1" "$APP/deploy.log" || fail "deploy.log does not record exit 1"
grep -q 'RESULT: rolled-back' "$APP/deploy.log" || fail "deploy.log does not record the rollback"
[ "$(state_of .current-image)" = "$GOOD2" ] || fail ".current-image changed"
[ "$(health "$PORT")" = 200 ] || fail "previous release is not serving after the rollback"
[ "$(app_image "$ID")" = "$GOOD2" ] || fail "app does not run good2 after the rollback"
if present "$BAD"; then fail "the rolled-back release's image was not removed"; fi
present "$GOOD3" || fail "the previous release's image was removed"
HEALTH_TIMEOUT=""
ensure_tags

log "remote-deploy: bad release (health 503) is rolled back within the 90 s timeout -> exit 1"
start=$SECONDS
run remote-deploy.sh "$BAD"
elapsed=$((SECONDS - start))
expect_rc 1 "deploy of the bad release"
said 'ROLLED BACK' || fail "no ROLLED BACK message"
said 'RESULT: rolled-back' || fail "no RESULT: rolled-back line"
said 'health: 503, not 200 within 90 s' || fail "the bad release did not answer 503 for the whole 90 s"
((elapsed >= 90 && elapsed < 200)) || fail "bad deploy took ${elapsed}s (expected 90 s poll plus rollback)"
[ "$(state_of .current-image)" = "$GOOD2" ] || fail ".current-image changed after a failed deploy"
[ "$(state_of .previous-image)" = "$GOOD3" ] || fail ".previous-image changed after a failed deploy"
[ "$(health "$PORT")" = 200 ] || fail "previous release is not serving after the rollback"
[ "$(app_image "$ID")" = "$GOOD2" ] || fail "app does not run the previous release after the rollback"
[ "$(psql_db 'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL;')" = "$MIGRATIONS" ] ||
  fail "migration history changed"
log "bad deploy failed after ${elapsed}s and good2 serves again"
ensure_tags

HEALTH_TIMEOUT=20
log "remote-deploy: rollback target also unhealthy -> exit 2, state unchanged"
printf '%s\n' "$BAD2" >"$APP/.current-image"
run remote-deploy.sh "$BAD"
expect_rc 2 "deploy whose rollback fails"
said 'ROLLBACK FAILED' || fail "no ROLLBACK FAILED message"
said 'RESULT: rollback-failed' || fail "no RESULT: rollback-failed line"
[ "$(state_of .current-image)" = "$BAD2" ] || fail ".current-image changed after a failed rollback"

log "ops rollback <full tag>: redeploys through remote-deploy.sh"
run ops.sh rollback "${GOOD##*:}"
expect_rc 0 "ops rollback to good"
[ "$(state_of .current-image)" = "$GOOD" ] || fail ".current-image is not good after ops rollback"
[ "$(state_of .previous-image)" = "$BAD2" ] || fail ".previous-image is not the replaced release"
[ "$(health "$PORT")" = 200 ] || fail "health is not 200 after ops rollback"
[ "$(app_image "$ID")" = "$GOOD" ] || fail "app does not run good after ops rollback"
ensure_tags

log "ops rollback <short tag>: unique prefix resolves, unknown and ambiguous prefixes change nothing"
PREFIX="$(hex40 | cut -c1-7)"
AMBIG1="$REPO_REF:$PREFIX$(hex40 | cut -c1-33)"
AMBIG2="$REPO_REF:$PREFIX$(hex40 | cut -c1-33)"
tag "$RUNNER" "$AMBIG1"
tag "$RUNNER" "$AMBIG2"
run ops.sh status
expect_rc 0 "ops status with several releases"
for r in "$GOOD" "$GOOD2" "$AMBIG1"; do
  t="${r##*:}"
  said "  ${t:0:7}  $t" || fail "status does not list release $t"
done
said "${GOOD##*:} (current)" || fail "status does not mark the current release"
before="$(snapshot)"
run ops.sh rollback "$PREFIX"
expect_rc 1 "ops rollback with an ambiguous prefix"
said 'RESULT: ambiguous-tag' || fail "no RESULT: ambiguous-tag line"
said "${AMBIG1##*:}" || fail "the ambiguous candidates are not listed"
said "${AMBIG2##*:}" || fail "the ambiguous candidates are not listed"
UNKNOWN=""
while [ -z "$UNKNOWN" ]; do
  UNKNOWN="$(hex40 | cut -c1-8)"
  if grep -q "^$UNKNOWN" < <(docker image ls --format '{{.Tag}}' "$REPO_REF"); then UNKNOWN=""; fi
done
run ops.sh rollback "$UNKNOWN"
expect_rc 1 "ops rollback with an unknown prefix"
said 'RESULT: unknown-tag' || fail "no RESULT: unknown-tag line"
said "no release on this server starts with $UNKNOWN; give the full 40-character SHA" || fail "no unknown-tag message"
same_as "$before" || fail "an unresolvable rollback tag changed something"
G2="${GOOD2##*:}"
run ops.sh rollback "${G2:0:9}"
expect_rc 0 "ops rollback with a unique prefix"
said "rollback: ${G2:0:9} is release $G2" || fail "the resolved release is not reported"
[ "$(state_of .current-image)" = "$GOOD2" ] || fail ".current-image is not good2 after a short-tag rollback"
[ "$(app_image "$ID")" = "$GOOD2" ] || fail "app does not run good2 after a short-tag rollback"
ensure_tags

log "ops rollback to a bad release -> exit 1, good2 restored"
run ops.sh rollback "${BAD##*:}"
expect_rc 1 "ops rollback to a bad release"
[ "$(app_image "$ID")" = "$GOOD2" ] || fail "ops rollback to a bad release did not restore good2"
ensure_tags

log "remote-deploy: first-ever deploy that is unhealthy exits 1, app stopped, db left running"
cp "$APP/.env" "$APP2/.env"
run_in "$H2" "$ID2" "$PORT2" remote-deploy.sh "$BAD"
expect_rc 1 "first deploy of the bad release"
said 'no previous version to roll back to' || fail "no first-deploy message"
said 'RESULT: first-deploy-failed' || fail "no RESULT: first-deploy-failed line"
[ ! -e "$APP2/.current-image" ] || fail ".current-image written by a failed first deploy"
[ "$(docker inspect -f '{{.State.Running}}' "$(service_id "$ID2" db)")" = true ] || fail "db is not running"
[ "$(docker inspect -f '{{.State.Running}}' "$(service_id "$ID2" app)")" = false ] || fail "app is still running"

printf 'OK\n'
