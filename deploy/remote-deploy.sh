#!/bin/bash
# Deploys one release on the server: remote-deploy.sh ghcr.io/suhanr/academy:<git sha>
# Runs as `academy` in /home/academy/app, started by the forced command (`deploy <ref>`) or by
# `ops.sh rollback <tag>`.
#
#   1. pull <ref> and <ref>-tools unless they are already present (tags are immutable git shas,
#      so a present tag is the same image; this also lets a rollback work while GHCR is down)
#   2. apply migrations with the tools image (`migrate` one-off). Migrations are never reverted:
#      they must stay backward compatible with the previous release (add before remove).
#   3. start `app` on the new image and poll http://127.0.0.1:3100/api/health for up to 90 s
#   4. healthy   -> .previous-image = old current, .current-image = <ref>, exit 0
#      unhealthy -> start the image from .current-image again and poll again:
#                   healthy -> exit 1 (rolled back), unhealthy -> exit 2 (rollback failed)
#      first deploy (no .current-image) unhealthy -> app stopped, db left running, exit 1
#   Failures before `app` is touched (pull, migration) exit 1; the running version keeps serving.
# Exit 64: bad usage. Never depends on backups.
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

ensure_image() {
  if docker image inspect "$1" >/dev/null 2>&1; then
    log "image present: $1"
  else
    log "pulling $1"
    docker pull --quiet "$1" >/dev/null
  fi
}

ensure_images() {
  ensure_image "$1" && ensure_image "$1-tools"
}

start_app() {
  use_image "$1"
  compose up -d --pull never app
}

show_app_logs() {
  log "last app log lines:"
  compose logs --no-color --tail 40 app 2>&1 | sed 's/^/    /' || true
}

main() {
  [[ $# -eq 1 ]] || die "$EX_USAGE" "usage: remote-deploy.sh ghcr.io/suhanr/academy:<git sha>"
  local ref="$1"
  [[ $ref =~ $RE_IMAGE_REF ]] || die "$EX_USAGE" "invalid image reference (expected $IMAGE_REPO:<7-40 hex>)"

  local cmd
  for cmd in docker curl flock timeout; do
    command -v "$cmd" >/dev/null || die 1 "$cmd is not installed"
  done
  [[ -f $APP_DIR/docker-compose.yml ]] || die 1 "$APP_DIR/docker-compose.yml is missing (run sync first)"
  [[ -f $APP_DIR/.env ]] || die 1 "$APP_DIR/.env is missing (run provision first)"
  docker info >/dev/null 2>&1 || die 1 "the Docker daemon is not reachable (run provision first)"

  take_lock
  local current
  current="$(read_state .current-image)"
  log "deploying $ref (current: ${current:-none})"

  if ! ensure_images "$ref"; then
    die 1 "could not pull $ref; nothing was changed, ${current:-nothing} is still serving"
  fi

  use_image "$ref"
  log "applying migrations"
  if ! compose --profile tools run --rm -T --pull never migrate </dev/null; then
    die 1 "migration failed; app was not restarted, ${current:-nothing} is still serving"
  fi

  log "starting app on $ref"
  if start_app "$ref" && wait_healthy; then
    if [[ -n $current && $current != "$ref" ]]; then
      write_state .previous-image "$current"
    fi
    write_state .current-image "$ref"
    log "deployed $ref"
    exit 0
  fi

  show_app_logs
  if [[ -z $current ]]; then
    compose stop app >/dev/null 2>&1 || true
    die 1 "first deploy of $ref is unhealthy and there is no previous version to roll back to; app stopped, database left running"
  fi

  log "rolling back to $current"
  if ensure_images "$current" && start_app "$current" && wait_healthy; then
    printf 'ROLLED BACK: %s was unhealthy; %s is serving again\n' "$ref" "$current" >&2
    exit 1
  fi
  show_app_logs
  printf 'ROLLBACK FAILED: %s was unhealthy and %s did not become healthy again\n' "$ref" "$current" >&2
  exit 2
}

main "$@"
