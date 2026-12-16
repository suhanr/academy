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
#   Failures before `app` is touched (lock, pull, migration) exit 1; the running version keeps
#   serving.
#   5. after exit 0 or a successful rollback, local release images other than current and
#      previous (and their -tools siblings) are removed with `docker image rm` (never a prune;
#      images in use are skipped; nothing outside ghcr.io/suhanr/academy is touched).
# Every outcome once logging has started prints one `RESULT: <word>` line (deployed, not-changed,
# rolled-back, first-deploy-failed, rollback-failed), followed only by the "finished with exit"
# log line, so the workflow can word its annotation.
# Output is also appended to ~/app/deploy.log, and a dropped SSH connection (workflow cancelled,
# runner gone) does not stop the script half-way: see start_log in lib.sh.
# Exit 64: bad usage. Never depends on backups.
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

# finish <exit code> <result word> [message]
finish() {
  local code="$1" result="$2"
  shift 2
  if (($# > 0)); then
    if ((code == 0)); then log "$*"; else printf 'ERROR: %s\n' "$*"; fi
  fi
  printf 'RESULT: %s\n' "$result"
  exit "$code"
}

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

# The db image is not an immutable sha tag and compose runs with --pull never, so a fresh server
# (or a pruned one) must fetch it once here, only when it is missing (never refreshed under a running db).
ensure_db_image() {
  local img
  img="$(compose config --images 2>/dev/null | grep -E '^postgres:' | head -n 1 || true)"
  [ -n "$img" ] || return 0
  ensure_image "$img"
}

start_app() {
  use_image "$1"
  compose up -d --pull never app
}

show_app_logs() {
  log "last app log lines:"
  compose logs --no-color --tail 40 app 2>&1 | sed 's/^/    /' || true
}

# Removes local release images (runner and -tools tags) except the given refs. Untagging only:
# `docker image rm` without -f refuses images that a container still uses, and that is fine.
prune_releases() {
  local keep=" $* " ref base
  while IFS= read -r ref; do
    [[ $ref =~ ^ghcr\.io/suhanr/academy:([0-9a-f]{7,40})(-tools)?$ ]] || continue
    base="$IMAGE_REPO:${BASH_REMATCH[1]}"
    [[ $keep != *" $base "* ]] || continue
    if docker image rm "$ref" >/dev/null 2>&1; then
      log "removed old image $ref"
    else
      log "kept $ref (still in use)"
    fi
  done < <(docker image ls --format '{{.Repository}}:{{.Tag}}' "$IMAGE_REPO" 2>/dev/null || true)
}

main() {
  [[ $# -eq 1 ]] || die "$EX_USAGE" "usage: remote-deploy.sh ghcr.io/suhanr/academy:<git sha>"
  local ref="$1"
  [[ $ref =~ $RE_IMAGE_REF ]] || die "$EX_USAGE" "invalid image reference (expected $IMAGE_REPO:<7-40 hex>)"

  local cmd
  for cmd in docker curl flock timeout tee; do
    command -v "$cmd" >/dev/null || die 1 "$cmd is not installed"
  done
  [[ -d $APP_DIR && ! -L $APP_DIR ]] || die 1 "$APP_DIR is missing (run sync first)"
  start_log deploy.log
  trap 'log "remote-deploy.sh $ref finished with exit $?"' EXIT
  [[ -f $APP_DIR/docker-compose.yml ]] || finish 1 not-changed "$APP_DIR/docker-compose.yml is missing (run sync first)"
  [[ -f $APP_DIR/.env ]] || finish 1 not-changed "$APP_DIR/.env is missing (run provision first)"
  docker info >/dev/null 2>&1 || finish 1 not-changed "the Docker daemon is not reachable (run provision first)"

  take_lock || finish 1 not-changed "another deploy/provision/create-admin still holds the lock; nothing was changed"
  local current previous
  current="$(read_state .current-image)"
  previous="$(read_state .previous-image)"
  log "deploying $ref (current: ${current:-none})"

  if ! { use_image "$ref" && ensure_images "$ref" && ensure_db_image; }; then
    finish 1 not-changed "could not pull $ref (or the database image); nothing was changed, ${current:-nothing} is still serving"
  fi

  use_image "$ref"
  log "applying migrations"
  if ! compose --profile tools run --rm -T --pull never migrate </dev/null; then
    finish 1 not-changed "migration failed; app was not restarted, ${current:-nothing} is still serving"
  fi

  log "starting app on $ref"
  if start_app "$ref" && wait_healthy; then
    if [[ -n $current && $current != "$ref" ]]; then
      write_state .previous-image "$current"
      previous="$current"
    fi
    write_state .current-image "$ref"
    prune_releases "$ref" "$previous"
    finish 0 deployed "deployed $ref"
  fi

  show_app_logs
  if [[ -z $current ]]; then
    compose stop app >/dev/null 2>&1 || true
    finish 1 first-deploy-failed "first deploy of $ref is unhealthy and there is no previous version to roll back to; app stopped, database left running"
  fi

  log "rolling back to $current"
  if ensure_images "$current" && start_app "$current" && wait_healthy; then
    prune_releases "$current" "$previous"
    finish 1 rolled-back "ROLLED BACK: $ref was unhealthy; $current is serving again"
  fi
  show_app_logs
  finish 2 rollback-failed "ROLLBACK FAILED: $ref was unhealthy and $current did not become healthy again"
}

main "$@"
