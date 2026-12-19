#!/bin/bash
# One-time (and idempotent) setup of the academy user's side, started by the forced command
# `provision` after a `sync`. Runs as `academy`, never as root, and needs no sudo: the root
# bootstrap (deploy/bootstrap-root.sh) already installed the packages, the subuid/subgid ranges,
# the cgroup delegation drop-in and linger.
#
# Input: KEY=value lines on stdin, exactly these keys, each once (values are never printed):
#   GHCR_USER    GitHub user that owns the read-only package token
#   GHCR_TOKEN   token with read:packages only
#   SMTP_URL     OPTIONAL. smtp://user:pass@host:port or smtps://...  (special characters
#                URL-encoded). Absent or empty: email is off (MAIL_TRANSPORT=disabled, no SMTP_URL
#                line in .env); registration and password reset then show "email is not available".
#   MAIL_FROM    OPTIONAL. Default: Shikhi.AI <no-reply@academy.suhanurrahman.com>
# Anything else on stdin (unknown or repeated keys, control characters, quotes, '#', backslash,
# backtick, surrounding spaces) is refused with exit 64 before any change.
#
# Steps:
#   1. rootless Docker: `dockerd-rootless-setuptool.sh install` if the user's daemon is not up,
#      then `systemctl --user enable --now docker`. Before that it checks that linger is on and
#      the user's systemd bus exists ($XDG_RUNTIME_DIR/bus), with a message saying what root
#      has to do if not (nothing is changed then)
#   2. warn loudly if the memory/pids cgroup controllers are not delegated to the user (then
#      compose's mem_limit/pids_limit are silently ignored)
#   3. write ~/app/.env (mode 600): POSTGRES_PASSWORD kept if present, generated otherwise;
#      DATABASE_URL built from it; `$` in values is written as `$$` because compose interpolates
#      .env values (it turns `$$` back into `$`)
#   4. docker login ghcr.io with the token on stdin (--password-stdin)
#   5. self-check: docker info, docker compose config
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

readonly APP_URL_VALUE="https://academy.suhanurrahman.com"
readonly REGISTRY="ghcr.io"
readonly MAIL_FROM_DEFAULT="Shikhi.AI <no-reply@academy.suhanurrahman.com>"

# Characters a value may never contain in .env: quotes and backslash change compose's dotenv
# parsing, '#' can start a comment, backtick is never needed.
has_unsafe_chars() {
  [[ $1 == *[\"\'\\\`#]* || $1 =~ ^[[:space:]] || $1 =~ [[:space:]]$ ]]
}

validate_input() {
  read_input GHCR_USER GHCR_TOKEN "?SMTP_URL" "?MAIL_FROM"
  local v
  [[ ${INPUT[GHCR_USER]} =~ ^[A-Za-z0-9]([A-Za-z0-9-]{0,38})$ ]] ||
    die "$EX_USAGE" "GHCR_USER is not a valid GitHub user name"
  [[ ${INPUT[GHCR_TOKEN]} =~ ^[A-Za-z0-9_]{20,255}$ ]] ||
    die "$EX_USAGE" "GHCR_TOKEN does not look like a GitHub token"
  if [[ -n ${INPUT[SMTP_URL]:-} ]]; then
    v="${INPUT[SMTP_URL]}"
    [[ $v =~ ^smtps?://[^[:space:]]+$ && ${#v} -le 1000 ]] ||
      die "$EX_USAGE" "SMTP_URL must be smtp://... or smtps://... without spaces"
    ! has_unsafe_chars "$v" || die "$EX_USAGE" "SMTP_URL contains a quote, backslash, backtick or '#' (URL-encode it)"
  fi
  if [[ -n ${INPUT[MAIL_FROM]:-} ]]; then
    v="${INPUT[MAIL_FROM]}"
    [[ $v == *@* && ${#v} -le 200 ]] || die "$EX_USAGE" "MAIL_FROM must contain an address and be at most 200 characters"
    ! has_unsafe_chars "$v" ||
      die "$EX_USAGE" "MAIL_FROM contains a quote, backslash, backtick, '#' or surrounding spaces"
  fi
}

# compose interpolates .env values: a literal `$` must be written as `$$`.
env_escape() {
  printf '%s' "${1//\$/\$\$}"
}

# systemctl --user (and the setup tool) need the user's own systemd instance, which runs without
# a login session only with linger on; its bus socket is $XDG_RUNTIME_DIR/bus.
check_user_systemd() {
  local user linger
  user="$(id -un)"
  linger="$(loginctl show-user "$user" --property=Linger --value 2>/dev/null || true)"
  if [[ $linger != yes && ! -e $LINGER_FILE ]]; then
    die 1 "linger is not enabled for $user, so its systemd (and Docker) stop without a login session. As root: 'loginctl enable-linger $user' (deploy/bootstrap-root.sh does this), then run provision again."
  fi
  [[ -S $USER_RUNTIME_DIR/bus ]] ||
    die 1 "the systemd user bus $USER_RUNTIME_DIR/bus is missing, so 'systemctl --user' cannot work. Check as root: 'loginctl enable-linger $user' and 'systemctl status user@$(id -u).service' (re-run deploy/bootstrap-root.sh), then run provision again."
}

setup_rootless_docker() {
  check_user_systemd
  if docker info >/dev/null 2>&1; then
    log "docker: the user's daemon is reachable"
  else
    command -v dockerd-rootless-setuptool.sh >/dev/null ||
      die 1 "dockerd-rootless-setuptool.sh is missing (the root bootstrap installs docker-ce-rootless-extras)"
    log "docker: installing rootless Docker for $(id -un)"
    dockerd-rootless-setuptool.sh install
  fi
  systemctl --user enable docker >/dev/null || die 1 "systemctl --user enable docker failed"
  systemctl --user is-active --quiet docker || systemctl --user start docker ||
    die 1 "systemctl --user start docker failed"
  local i
  for i in $(seq 1 30); do
    docker info >/dev/null 2>&1 && break
    ((i < 30)) || die 1 "the rootless Docker daemon did not come up"
    sleep 1
  done
}

check_cgroup_delegation() {
  local controllers=""
  [[ -r $CGROUP_CONTROLLERS_FILE ]] && controllers="$(<"$CGROUP_CONTROLLERS_FILE")"
  local missing=() c
  for c in memory pids; do
    [[ " $controllers " == *" $c "* ]] || missing+=("$c")
  done
  if ((${#missing[@]} > 0)); then
    warn "cgroup controllers not delegated to this user: ${missing[*]} ($CGROUP_CONTROLLERS_FILE)."
    warn "The containers' mem_limit/pids_limit are IGNORED until root re-runs deploy/bootstrap-root.sh."
  else
    log "cgroup: memory and pids controllers are delegated"
  fi
}

# Prints the POSTGRES_PASSWORD from an existing .env, or nothing. Refuses a malformed one.
existing_db_password() {
  local file="$APP_DIR/.env" lines
  [[ -f $file ]] || return 0
  lines="$(grep -c '^POSTGRES_PASSWORD=' "$file" || true)"
  [[ $lines -le 1 ]] || die 1 "$file has more than one POSTGRES_PASSWORD line; fix it by hand"
  [[ $lines -eq 1 ]] || return 0
  local value
  value="$(sed -n 's/^POSTGRES_PASSWORD=//p' "$file")"
  [[ $value =~ ^[A-Za-z0-9]{16,128}$ ]] ||
    die 1 "the existing POSTGRES_PASSWORD in $file is not 16-128 letters/digits; fix it by hand"
  printf '%s' "$value"
}

write_env() {
  local password kept=1
  password="$(existing_db_password)"
  if [[ -z $password ]]; then
    kept=0
    # A new password would not match an existing database volume.
    if docker volume inspect "${COMPOSE_PROJECT}_pgdata" >/dev/null 2>&1; then
      die 1 "volume ${COMPOSE_PROJECT}_pgdata exists but .env has no POSTGRES_PASSWORD; restore the old .env instead of generating a new password"
    fi
    password="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
    [[ $password =~ ^[0-9a-f]{48}$ ]] || die 1 "could not generate a database password"
  fi

  local tmp
  tmp="$(mktemp "$APP_DIR/.env.XXXXXXXX")"
  chmod 600 -- "$tmp"
  {
    printf '# Written by provision.sh; re-running provision rewrites it (POSTGRES_PASSWORD is kept).\n'
    printf 'POSTGRES_PASSWORD=%s\n' "$password"
    printf 'DATABASE_URL=postgresql://academy:%s@db:5432/academy\n' "$password"
    printf 'APP_URL=%s\n' "$APP_URL_VALUE"
    if [[ -n ${INPUT[SMTP_URL]:-} ]]; then
      printf 'MAIL_TRANSPORT=smtp\n'
      printf 'SMTP_URL=%s\n' "$(env_escape "${INPUT[SMTP_URL]}")"
    else
      printf 'MAIL_TRANSPORT=disabled\n'
    fi
    printf 'MAIL_FROM=%s\n' "$(env_escape "${INPUT[MAIL_FROM]:-$MAIL_FROM_DEFAULT}")"
    printf 'NODE_ENV=production\n'
  } >"$tmp"
  mv -f -T -- "$tmp" "$APP_DIR/.env"
  if ((kept)); then
    log ".env written (POSTGRES_PASSWORD kept)"
  else
    log ".env written (POSTGRES_PASSWORD generated)"
  fi
  if [[ -n ${INPUT[SMTP_URL]:-} ]]; then
    log "mail: smtp transport"
  else
    log "mail: DISABLED (no SMTP_URL given); registration and password reset are off until you add SMTP_URL and run provision again"
  fi
}

registry_login() {
  log "logging in to $REGISTRY as ${INPUT[GHCR_USER]}"
  printf '%s' "${INPUT[GHCR_TOKEN]}" |
    docker login "$REGISTRY" --username "${INPUT[GHCR_USER]}" --password-stdin >/dev/null ||
    die 1 "docker login $REGISTRY failed (check GHCR_USER and GHCR_TOKEN)"
}

self_check() {
  local version security
  version="$(docker info --format '{{.ServerVersion}}')" || die 1 "docker info failed"
  security="$(docker info --format '{{range .SecurityOptions}}{{println .}}{{end}}')"
  if [[ $security != *rootless* ]]; then
    warn "the Docker daemon at ${DOCKER_HOST:-the default socket} is not rootless"
  fi
  log "docker: server $version"
  local current
  current="$(read_state .current-image)"
  use_image "${current:-$PLACEHOLDER_IMAGE}"
  compose config --quiet || die 1 "docker compose config failed"
  log "compose: configuration is valid"
}

main() {
  [[ $# -eq 0 ]] || die "$EX_USAGE" "provision takes no arguments (input comes on stdin)"
  # (The sandbox test runs as root against a rootful daemon; the real server never does.)
  [[ $(id -u) -ne 0 || ${ACADEMY_TEST_MODE:-0} == 1 ]] || die 1 "must not run as root"
  validate_input

  local cmd
  for cmd in docker systemctl loginctl curl flock od timeout tee; do
    command -v "$cmd" >/dev/null || die 1 "$cmd is not installed"
  done
  [[ ! -L $APP_DIR ]] || die 1 "$APP_DIR is a symlink"
  mkdir -p -- "$APP_DIR"
  chmod 700 -- "$APP_DIR"
  [[ -f $APP_DIR/docker-compose.yml ]] || die 1 "$APP_DIR/docker-compose.yml is missing (run sync first)"
  start_log provision.log

  setup_rootless_docker
  check_cgroup_delegation
  take_lock || die 1 "a deploy or create-admin is still running; try again later"
  write_env
  registry_login
  self_check
  log "provision complete"
}

main "$@"
