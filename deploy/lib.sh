# shellcheck shell=bash
# shellcheck disable=SC2034  # constants used by the scripts that source this file
# Shared helpers for the server-side scripts (remote-deploy.sh, ops.sh, provision.sh).
# Sourced, never executed. On the server these files live flat in /home/academy/app (synced with
# `tar -C deploy -c .`) and run as the `academy` user through the forced command
# /usr/local/lib/academy/entry.sh, which starts them with `env -i` (HOME, USER, LOGNAME, SHELL,
# PATH, LANG only). Nothing here trusts any other environment variable in production.
#
# Test seam: ACADEMY_TEST_MODE=1 (only reachable by calling the scripts directly, never through
# entry.sh, whose `env -i` drops it) lets deploy/test-remote.sh run the real scripts against the
# sandbox's rootful dockerd with a scratch HOME:
#   - DOCKER_HOST is left as the caller has it (rootless socket otherwise),
#   - the compose project name comes from ACADEMY_TEST_PROJECT (must start with academy-test-),
#   - $APP_DIR/docker-compose.test.yml is added as an override file (the test uses it to move the
#     published port), and the health URL uses ACADEMY_TEST_PORT,
#   - ACADEMY_TEST_HEALTH_TIMEOUT shortens the health poll, ACADEMY_TEST_LOCK_WAIT the deploy lock
#     wait, and ACADEMY_TEST_CGROUP_FILE, ACADEMY_TEST_RUNTIME_DIR and ACADEMY_TEST_LINGER_FILE
#     replace the user slice's cgroup.controllers, /run/user/<uid> and the linger marker.
# No production file is edited for the tests.
set -euo pipefail
umask 077
# Character classes and ${#var} count characters, not bytes (admin names may be Bangla).
export LC_ALL=C.UTF-8

readonly IMAGE_REPO="ghcr.io/suhanr/academy"
# Must match deploy/entry.sh (deploy <image-ref>) exactly; checked again here (defence in depth).
readonly RE_IMAGE_REF='^ghcr\.io/suhanr/academy:[0-9a-f]{7,40}$'
readonly RE_TAG='^[0-9a-f]{7,40}$'
readonly EX_USAGE=64
# Used only where compose needs APP_IMAGE to parse the file (ps, logs, config) and no release
# has been recorded yet; never started.
readonly PLACEHOLDER_IMAGE="$IMAGE_REPO:0000000"

: "${HOME:?HOME must be set}"
APP_DIR="$HOME/app"
COMPOSE_FILE_ARGS=(-f "$APP_DIR/docker-compose.yml")
HEALTH_TIMEOUT=90
LOCK_WAIT=900
ACADEMY_UID="$(id -u)"
CGROUP_CONTROLLERS_FILE="/sys/fs/cgroup/user.slice/user-$ACADEMY_UID.slice/user@$ACADEMY_UID.service/cgroup.controllers"
USER_RUNTIME_DIR="/run/user/$ACADEMY_UID"
LINGER_FILE="/var/lib/systemd/linger/$(id -un)"

if [[ ${ACADEMY_TEST_MODE:-0} == 1 ]]; then
  [[ ${ACADEMY_TEST_PROJECT:-} =~ ^academy-test-[a-z0-9-]{1,40}$ ]] ||
    { printf 'test mode: ACADEMY_TEST_PROJECT must match academy-test-*\n' >&2; exit "$EX_USAGE"; }
  [[ ${ACADEMY_TEST_PORT:-} =~ ^[0-9]{4,5}$ ]] ||
    { printf 'test mode: ACADEMY_TEST_PORT must be a port number\n' >&2; exit "$EX_USAGE"; }
  COMPOSE_PROJECT="$ACADEMY_TEST_PROJECT"
  HEALTH_PORT="$ACADEMY_TEST_PORT"
  COMPOSE_FILE_ARGS+=(-f "$APP_DIR/docker-compose.test.yml")
  if [[ ${ACADEMY_TEST_HEALTH_TIMEOUT:-} =~ ^[0-9]{1,3}$ ]]; then
    HEALTH_TIMEOUT="$ACADEMY_TEST_HEALTH_TIMEOUT"
  fi
  if [[ ${ACADEMY_TEST_LOCK_WAIT:-} =~ ^[0-9]{1,3}$ ]]; then
    LOCK_WAIT="$ACADEMY_TEST_LOCK_WAIT"
  fi
  CGROUP_CONTROLLERS_FILE="${ACADEMY_TEST_CGROUP_FILE:-$CGROUP_CONTROLLERS_FILE}"
  USER_RUNTIME_DIR="${ACADEMY_TEST_RUNTIME_DIR:-$USER_RUNTIME_DIR}"
  LINGER_FILE="${ACADEMY_TEST_LINGER_FILE:-$LINGER_FILE}"
else
  COMPOSE_PROJECT="academy"
  HEALTH_PORT=3100
  # Rootless Docker: the user's own daemon socket, and the user's systemd/dbus for systemctl --user.
  export XDG_RUNTIME_DIR="$USER_RUNTIME_DIR"
  export DOCKER_HOST="unix://$XDG_RUNTIME_DIR/docker.sock"
  export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
  unset COMPOSE_PROJECT_NAME COMPOSE_FILE COMPOSE_PROFILES DOCKER_CONTEXT
fi
readonly APP_DIR COMPOSE_PROJECT HEALTH_PORT HEALTH_TIMEOUT LOCK_WAIT CGROUP_CONTROLLERS_FILE USER_RUNTIME_DIR LINGER_FILE
readonly HEALTH_URL="http://127.0.0.1:$HEALTH_PORT/api/health"
export APP_DIR

log() { printf '%s %s\n' "$(date -u +%H:%M:%S)" "$*"; }
warn() { printf 'WARNING: %s\n' "$*" >&2; }
die() {
  local code="$1"
  shift
  printf 'ERROR: %s\n' "$*" >&2
  exit "$code"
}

# docker compose, always from $APP_DIR (the .env there feeds ${POSTGRES_PASSWORD} interpolation)
# and always with the fixed project name.
compose() {
  (cd "$APP_DIR" && docker compose --project-directory "$APP_DIR" -p "$COMPOSE_PROJECT" \
    "${COMPOSE_FILE_ARGS[@]}" --env-file "$APP_DIR/.env" "$@")
}

# Exports the image pair compose uses for a release: the runner and its `-tools` sibling.
use_image() {
  [[ $1 =~ $RE_IMAGE_REF || $1 == "$PLACEHOLDER_IMAGE" ]] || die 1 "invalid image reference"
  export APP_IMAGE="$1"
  export TOOLS_IMAGE="$1-tools"
}

# Prints the image recorded in $APP_DIR/<file> (.current-image / .previous-image), or nothing if
# the file is absent. A file with anything but one valid reference is an error, not a guess.
read_state() {
  local file="$APP_DIR/$1" value
  [[ -e $file ]] || return 0
  [[ -f $file && ! -L $file ]] || die 1 "$file is not a regular file"
  value="$(head -c 200 -- "$file")"
  value="${value%$'\n'}"
  [[ $value =~ $RE_IMAGE_REF ]] || die 1 "$file does not hold a valid image reference"
  printf '%s' "$value"
}

# Atomically replaces $APP_DIR/<file> with one image reference.
write_state() {
  local file="$APP_DIR/$1" tmp
  [[ $2 =~ $RE_IMAGE_REF ]] || die 1 "refusing to record an invalid image reference"
  tmp="$(mktemp "$APP_DIR/.state.XXXXXXXX")"
  printf '%s\n' "$2" >"$tmp"
  chmod 600 -- "$tmp"
  mv -f -T -- "$tmp" "$file"
}

# Serialises everything that changes the stack or its data (deploy, rollback, provision,
# create-admin). Returns 1 if the lock is still held by someone else after LOCK_WAIT seconds.
take_lock() {
  exec 9>"$APP_DIR/.deploy.lock"
  if ! flock -n 9; then
    log "another deploy/provision/create-admin is running; waiting up to $LOCK_WAIT s for it"
    flock -w "$LOCK_WAIT" 9 || return 1
  fi
}

# From here on, all output also goes to $APP_DIR/<name> (append; rotated to <name>.1 past
# 512 KiB, so at most about 1 MiB is kept), and the script survives its SSH client going away:
# SIGHUP/SIGPIPE are ignored (inherited by every child), and `tee -p` keeps writing the log file
# after the pipe to the client breaks, so no write of ours ever fails. Nothing secret is logged.
start_log() {
  local file="$APP_DIR/$1"
  trap '' HUP PIPE
  [[ ! -L $file ]] || die 1 "$file is a symlink"
  if [[ -f $file ]] && (($(stat -c %s -- "$file") > 524288)); then
    mv -f -T -- "$file" "$file.1"
  fi
  exec > >(tee -p -a -- "$file") 2>&1
  printf '=== %s %s (pid %d)\n' "$(date -u '+%Y-%m-%d %H:%M:%S UTC')" "${0##*/}" "$$"
}

# Prints the full 40-hex tags of the releases present locally (runner images, not -tools).
local_release_tags() {
  docker image ls --format '{{.Tag}}' "$IMAGE_REPO" 2>/dev/null | grep -E '^[0-9a-f]{40}$' | sort -u || true
}

# Prints the HTTP status of the local health endpoint (000 if unreachable).
health_code() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HEALTH_URL" 2>/dev/null)" || true
  printf '%s' "${code:-000}"
}

# Polls the local health endpoint until it returns 200 or HEALTH_TIMEOUT seconds pass.
wait_healthy() {
  local start=$SECONDS code="000" last_report=$SECONDS
  while ((SECONDS - start < HEALTH_TIMEOUT)); do
    code="$(health_code)"
    if [[ $code == 200 ]]; then
      log "health: 200 after $((SECONDS - start)) s"
      return 0
    fi
    if ((SECONDS - last_report >= 15)); then
      log "health: still $code after $((SECONDS - start)) s"
      last_report=$SECONDS
    fi
    sleep 2
  done
  log "health: $code, not 200 within $HEALTH_TIMEOUT s"
  return 1
}

# Prints the length of $1 in bytes (${#var} counts characters under C.UTF-8).
byte_length() {
  local LC_ALL=C
  printf '%s' "${#1}"
}

# Reads at most 16 KiB of `KEY=value` lines from stdin into the associative array INPUT.
# Usage: read_input KEY1 KEY2 ... (the allow-list; every listed key is required exactly once).
# (Quote ?KEY, it is a shell glob otherwise.)
# A key written ?KEY is optional: it may be absent or empty (then INPUT[KEY] stays unset); if
# given it must still be unique and free of control characters.
# Rejects (exit 64, nothing done): unknown or duplicate keys, missing keys, lines that are not
# KEY=value, empty values, control characters (CR, tab, escape...) and oversized input.
# Values are never printed.
declare -A INPUT=()
read_input() {
  local -A allowed=() optional=() seen=()
  local key raw line value
  for key in "$@"; do
    allowed[${key#\?}]=1
    [[ $key != \?* ]] || optional[${key#\?}]=1
  done
  # NUL bytes become \001, a control character, so they are refused like any other.
  raw="$(timeout 60 head -c 16385 | tr '\000' '\001')" ||
    die "$EX_USAGE" "could not read the input lines from stdin"
  (($(byte_length "$raw") <= 16384)) || die "$EX_USAGE" "input on stdin is too large"
  local count=0
  while IFS= read -r line; do
    [[ -n $line ]] || continue
    count=$((count + 1))
    ((count <= 32)) || die "$EX_USAGE" "too many input lines"
    [[ $line =~ ^([A-Z][A-Z0-9_]{0,31})=(.*)$ ]] || die "$EX_USAGE" "input line $count is not KEY=value"
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    [[ -n ${allowed[$key]:-} ]] || die "$EX_USAGE" "input key $key is not allowed"
    [[ -z ${seen[$key]+x} ]] || die "$EX_USAGE" "input key $key given twice"
    [[ -n $value || -n ${optional[$key]:-} ]] || die "$EX_USAGE" "input key $key is empty"
    [[ $value != *[[:cntrl:]]* ]] || die "$EX_USAGE" "input key $key contains control characters"
    ((${#value} <= 2048)) || die "$EX_USAGE" "input key $key is too long"
    seen[$key]=1
    [[ -z $value ]] || INPUT[$key]="$value"
  done < <(printf '%s\n' "$raw") # a pipe: a here-string may be spooled to a temp file
  for key in "$@"; do
    [[ $key == \?* || -n ${INPUT[$key]+x} ]] || die "$EX_USAGE" "input key $key is missing"
  done
}
