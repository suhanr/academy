#!/bin/bash
# Fixed allow-list of operations, started by the forced command as `ops <action> [arg]`:
#   status              compose ps, current/previous image, local health status (read-only)
#   logs [lines]        last app log lines, default 200, at most 1000, no follow (read-only)
#   rollback <tag>      redeploy ghcr.io/suhanr/academy:<tag> through remote-deploy.sh, so the same
#                       health check and automatic rollback apply (exit 0 / 1 / 2 as there)
#   create-admin        reads ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD as KEY=value lines from
#                       stdin (never from arguments) and runs the app's create-admin script in the
#                       current release's tools image
# Every argument is checked against its own grammar before anything else runs; an unknown action
# or a malformed argument exits 64 and does nothing.
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

usage() {
  die "$EX_USAGE" "usage: ops.sh status | logs [1-1000] | rollback <7-40 hex tag> | create-admin (input on stdin)"
}

require_env() {
  [[ -f $APP_DIR/.env ]] || die 1 "$APP_DIR/.env is missing (run provision first)"
  [[ -f $APP_DIR/docker-compose.yml ]] || die 1 "$APP_DIR/docker-compose.yml is missing (run sync first)"
}

# compose needs APP_IMAGE to parse the file; ps and logs do not care which.
use_recorded_image() {
  local current
  current="$(read_state .current-image)"
  use_image "${current:-$PLACEHOLDER_IMAGE}"
}

do_status() {
  require_env
  local current previous
  current="$(read_state .current-image)"
  previous="$(read_state .previous-image)"
  printf 'current image:  %s\n' "${current:-none}"
  printf 'previous image: %s\n' "${previous:-none}"
  printf 'local health:   %s (%s)\n' "$(health_code)" "$HEALTH_URL"
  use_recorded_image
  compose ps --all --format 'table {{.Service}}\t{{.Image}}\t{{.State}}\t{{.Status}}'
}

do_logs() {
  local lines="$1"
  require_env
  use_recorded_image
  compose logs --no-color --timestamps --tail "$lines" app
}

# Same rules as the app (src/server/auth/admin-user.ts, service.ts and admin-cli.ts): name 1-100
# characters after trimming, email at most 254 characters, password 8+ characters and at most
# 72 bytes. The email pattern is a conservative subset of what the app accepts.
do_create_admin() {
  read_input ADMIN_NAME ADMIN_EMAIL ADMIN_PASSWORD
  local name="${INPUT[ADMIN_NAME]}" email="${INPUT[ADMIN_EMAIL]}" password="${INPUT[ADMIN_PASSWORD]}"
  # Trim surrounding spaces the way the app does.
  name="${name#"${name%%[![:space:]]*}"}"
  name="${name%"${name##*[![:space:]]}"}"
  [[ -n $name && ${#name} -le 100 ]] || die "$EX_USAGE" "ADMIN_NAME must be 1-100 characters"
  [[ $name != -* ]] || die "$EX_USAGE" "ADMIN_NAME must not start with '-'"
  [[ ${#email} -le 254 && $email =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] ||
    die "$EX_USAGE" "ADMIN_EMAIL is not a valid email address"
  [[ $email != -* ]] || die "$EX_USAGE" "ADMIN_EMAIL must not start with '-'"
  [[ ${#password} -ge 8 ]] || die "$EX_USAGE" "ADMIN_PASSWORD must be at least 8 characters"
  (($(byte_length "$password") <= 72)) || die "$EX_USAGE" "ADMIN_PASSWORD must be at most 72 bytes"

  require_env
  local current
  current="$(read_state .current-image)"
  [[ -n $current ]] || die 1 "no release has been deployed yet; deploy first"
  use_image "$current"
  log "creating admin $email with $TOOLS_IMAGE"
  # The password reaches the container through the environment of this one compose call
  # (`-e ADMIN_PASSWORD` without a value copies it from there), never through an argument.
  ADMIN_PASSWORD="$password" compose --profile tools run --rm -T --pull never \
    -e ADMIN_PASSWORD migrate npm run --silent create-admin -- "$name" "$email" </dev/null
}

main() {
  [[ $# -ge 1 ]] || usage
  local action="$1"
  case "$action" in
    status)
      [[ $# -eq 1 ]] || usage
      do_status
      ;;
    logs)
      [[ $# -le 2 ]] || usage
      local lines="${2:-200}"
      [[ $lines =~ ^[1-9][0-9]{0,3}$ ]] || usage
      ((lines <= 1000)) || usage
      do_logs "$lines"
      ;;
    rollback)
      [[ $# -eq 2 && $2 =~ $RE_TAG ]] || usage
      exec /bin/bash "$APP_DIR/remote-deploy.sh" "$IMAGE_REPO:$2"
      ;;
    create-admin)
      [[ $# -eq 1 ]] || usage
      do_create_admin
      ;;
    *)
      usage
      ;;
  esac
}

main "$@"
