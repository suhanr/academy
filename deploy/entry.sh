#!/bin/bash
# Forced command for the academy deploy key.
# Installed by deploy/bootstrap-root.sh as /usr/local/lib/academy/entry.sh (root-owned, mode 755,
# not writable by academy). The deploy key's authorized_keys line is
#   command="/usr/local/lib/academy/entry.sh",restrict ssh-ed25519 ... academy-deploy
# so sshd runs this file for every login with that key, whatever the client asked for: the key can
# never open a shell, a pty or a forwarding. The client's request arrives in SSH_ORIGINAL_COMMAND
# and must be exactly one of (single spaces between words):
#   sync                 a plain (uncompressed) tar of the CONTENTS of the repo's deploy/ directory on
#                        stdin, made with `tar -C deploy -c .`, extracted flat into ~/app (so
#                        deploy/lib.sh becomes ~/app/lib.sh); never deletes, and .env, .current-image
#                        and .previous-image are never touched
#   deploy <image-ref>   ghcr.io/suhanr/academy:<7-40 lowercase hex>  -> ~/app/remote-deploy.sh <ref>
#   ops <action> [arg]   action [a-z][a-z0-9-]{0,31}; arg [A-Za-z0-9][A-Za-z0-9._@:-]{0,127} without ".."
#                        -> ~/app/ops.sh <action> [arg]  (ops.sh holds the action allow-list)
#   provision            env lines on stdin -> ~/app/provision.sh
# Anything else exits 64. Every word is matched by a whole-string regex and passed as its own argv
# entry with exec; nothing from the client is ever evaluated by a shell. The scripts always run
# under /bin/bash explicitly (academy's login shell is /bin/sh, which sshd uses only to start us).
# The source of truth is deploy/entry.sh in the repo; bootstrap-root.sh embeds an identical copy
# (deploy/test-bootstrap.sh diffs the two). Changing it needs a re-run of the bootstrap as root.
set -euo pipefail
umask 077
# Byte-wise regex ranges and sorting, whatever LANG/LC_* the client sent (sshd AcceptEnv).
export LC_ALL=C

readonly APP_DIR=/home/academy/app
readonly EX_USAGE=64
readonly MAX_TAR_BYTES=$((20 * 1024 * 1024))
readonly MAX_MEMBERS=500
readonly MAX_EXTRACTED_BYTES=$((50 * 1024 * 1024))
WORK=""

refuse() {
  printf 'refused: %s\n' "$1" >&2
  exit "$EX_USAGE"
}

# Runs ~/app/<script> with a clean environment and the validated words as separate arguments.
# stdin is passed through (provision and ops create-admin read lines from it).
run_script() {
  local name="$1"
  shift
  local script="$APP_DIR/$name"
  if [[ ! -f $script || -L $script ]]; then
    printf '%s is not installed in %s (run sync first)\n' "$name" "$APP_DIR" >&2
    exit 69
  fi
  exec env -i HOME=/home/academy USER=academy LOGNAME=academy SHELL=/bin/sh \
    PATH=/usr/local/bin:/usr/bin:/bin LANG=C.UTF-8 /bin/bash "$script" "$@"
}

# A member name from `tar -t --quoting-style=escape`: relative, components of [A-Za-z0-9._-] only,
# none starting with a dot or a dash (no .env, no ., no .., no -x), at most 4 levels deep.
valid_member() {
  local name="${1#./}"
  name="${name%/}"
  [[ -z $name ]] && return 0
  [[ $name =~ ^([A-Za-z0-9_][A-Za-z0-9._-]{0,99})(/[A-Za-z0-9_][A-Za-z0-9._-]{0,99}){0,3}$ ]]
}

# Removes the work dir even if the archive created directories without permissions (mode 000).
cleanup_work() {
  [[ -n ${WORK:-} && -d $WORK ]] || return 0
  chmod -R u+rwX -- "$WORK" 2>/dev/null || true
  rm -rf -- "$WORK"
}

# True if destination $1 (an absolute path under APP_DIR) is safe to create or replace: it resolves
# under APP_DIR and no existing component between APP_DIR and it is a symlink.
safe_dest() {
  local dest="$1" p
  case "$(realpath -m -- "$dest")" in
    "$APP_DIR"/*) ;;
    *) return 1 ;;
  esac
  p="$dest"
  while [[ $p != "$APP_DIR" ]]; do
    [[ ! -L $p ]] || return 1
    p="$(dirname -- "$p")"
  done
  [[ ! -L $APP_DIR ]]
}

# The sync contract (ruling R-E): the workflow sends `tar -C deploy -c .`, i.e. the CONTENTS of the
# repo's deploy/ directory, and they land flat in ~/app (~/app/docker-compose.yml, ~/app/lib.sh,
# ~/app/nginx/...). An archive made with `tar c deploy` would land in ~/app/deploy/ instead and the
# scripts would not be found; that is a workflow bug, not something this command guesses around.
# Only a plain, uncompressed tar is accepted.
do_sync() {
  [[ ! -L $APP_DIR ]] || refuse "$APP_DIR is a symlink"
  mkdir -p -- "$APP_DIR"
  WORK="$(mktemp -d "$APP_DIR/.sync.XXXXXXXX")"
  trap cleanup_work EXIT
  local work="$WORK"

  head -c "$((MAX_TAR_BYTES + 1))" >"$work/in.tar"
  local size
  size="$(stat -c %s -- "$work/in.tar")"
  ((size > 0)) || refuse "sync: empty archive on stdin"
  ((size <= MAX_TAR_BYTES)) || refuse "sync: archive larger than $MAX_TAR_BYTES bytes"
  # POSIX/GNU tar headers carry "ustar" at offset 257; compressed archives do not. The archive is
  # also only ever fed to tar through a pipe, where GNU tar never auto-decompresses.
  [[ $(tail -c +258 -- "$work/in.tar" | head -c 5) == ustar ]] ||
    refuse "sync: not a plain uncompressed tar archive"

  local names listing types total
  names="$(cat -- "$work/in.tar" | tar --quoting-style=escape -tf - 2>/dev/null)" ||
    refuse "sync: not a valid tar archive"
  listing="$(cat -- "$work/in.tar" | tar --quoting-style=escape -tvf - 2>/dev/null)" ||
    refuse "sync: not a valid tar archive"
  [[ -n $names ]] || refuse "sync: archive has no members"
  local count
  count="$(grep -c '' <<<"$names")"
  ((count <= MAX_MEMBERS)) || refuse "sync: more than $MAX_MEMBERS members"
  types="$(cut -c1 <<<"$listing")"
  [[ $(grep -c '' <<<"$types") -eq $count ]] || refuse "sync: could not list member types"
  total="$(awk '$3 ~ /^[0-9]+$/ { t += $3 } END { printf "%.0f", t }' <<<"$listing")"
  ((total <= MAX_EXTRACTED_BYTES)) || refuse "sync: members add up to more than $MAX_EXTRACTED_BYTES bytes"

  local name type
  while IFS= read -r name; do
    [[ $name != /* ]] || refuse "sync: absolute member name"
    valid_member "$name" || refuse "sync: member name not allowed: $name"
  done <<<"$names"
  # Only regular files and directories: no symlinks (l), hard links (h), devices (c, b) or fifos (p).
  while IFS= read -r type; do
    [[ $type == - || $type == d ]] || refuse "sync: member type '$type' not allowed (links, devices and fifos are refused)"
  done <<<"$types"

  # Extract into the private work dir first, then check what actually landed there.
  mkdir -- "$work/x"
  cat -- "$work/in.tar" | tar -xf - -C "$work/x" --no-same-owner --no-same-permissions 2>/dev/null ||
    refuse "sync: extraction failed"
  # Archive modes are not trusted: everything we keep is owner read/write (dirs also searchable).
  chmod -R u+rwX -- "$work/x" 2>/dev/null || refuse "sync: could not normalise permissions"
  local odd
  odd="$(find "$work/x" \( ! -type f ! -type d \) -o \( -type f -links +1 \) 2>/dev/null)" ||
    refuse "sync: could not inspect the extracted files"
  [[ -z $odd ]] || refuse "sync: archive produced a link or special file"

  # Validate every destination before replacing anything.
  local rel dest relfiles
  relfiles="$(cd "$work/x" && find . -type f -print)" || refuse "sync: could not list the extracted files"
  local files=()
  while IFS= read -r rel; do
    [[ -n $rel ]] || continue
    rel="${rel#./}"
    dest="$APP_DIR/$rel"
    safe_dest "$dest" || refuse "sync: destination $dest is outside $APP_DIR or behind a symlink"
    if [[ -e $dest || -L $dest ]]; then
      [[ -f $dest && ! -L $dest ]] || refuse "sync: $dest exists and is not a regular file"
    fi
    files+=("$rel")
  done <<<"$relfiles"

  for rel in "${files[@]}"; do
    dest="$APP_DIR/$rel"
    mkdir -p -- "$(dirname -- "$dest")"
    safe_dest "$dest" || refuse "sync: destination $dest changed while syncing"
    mv -f -T -- "$work/x/$rel" "$dest"
  done
  printf 'sync: %d file(s) installed in %s\n' "${#files[@]}" "$APP_DIR"
}

main() {
  [[ $(id -u) -ne 0 ]] || refuse "must not run as root"
  local cmd="${SSH_ORIGINAL_COMMAND-}"
  [[ -n $cmd ]] || refuse "no command given (interactive logins are not allowed)"
  ((${#cmd} <= 300)) || refuse "command too long"

  local re_ref='ghcr\.io/suhanr/academy:[0-9a-f]{7,40}'
  local re_action='[a-z][a-z0-9-]{0,31}'
  local re_arg='[A-Za-z0-9][A-Za-z0-9._@:-]{0,127}'

  if [[ $cmd == "sync" ]]; then
    do_sync
  elif [[ $cmd == "provision" ]]; then
    run_script provision.sh
  elif [[ $cmd =~ ^deploy\ ($re_ref)$ ]]; then
    run_script remote-deploy.sh "${BASH_REMATCH[1]}"
  elif [[ $cmd =~ ^ops\ ($re_action)(\ ($re_arg))?$ ]]; then
    local action="${BASH_REMATCH[1]}" arg="${BASH_REMATCH[3]}"
    [[ $arg != *..* ]] || refuse "ops argument must not contain '..'"
    if [[ -n $arg ]]; then
      run_script ops.sh "$action" "$arg"
    else
      run_script ops.sh "$action"
    fi
  else
    refuse "unknown command (allowed: sync | deploy <image-ref> | ops <action> [arg] | provision)"
  fi
}

main "$@"
