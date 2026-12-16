#!/bin/bash
# Forced command for the academy deploy key.
# Installed by deploy/bootstrap-root.sh as /usr/local/lib/academy/entry.sh (root-owned, mode 755,
# not writable by academy). The deploy key's authorized_keys line is
#   command="/usr/local/lib/academy/entry.sh",restrict ssh-ed25519 ... academy-deploy
# so sshd runs this file for every login with that key, whatever the client asked for: the key can
# never open a shell, a pty or a forwarding. The client's request arrives in SSH_ORIGINAL_COMMAND
# and must be exactly one of (single spaces between words):
#   sync                 a tar of the repo's deploy/ tree on stdin (`tar -C deploy -c .`), extracted
#                        flat into ~/app; .env, .current-image and .previous-image are never touched
#   deploy <image-ref>   ghcr.io/suhanr/academy:<7-40 lowercase hex>  -> ~/app/remote-deploy.sh <ref>
#   ops <action> [arg]   action [a-z][a-z0-9-]{0,31}; arg [A-Za-z0-9][A-Za-z0-9._@:-]{0,127} without ".."
#                        -> ~/app/ops.sh <action> [arg]  (ops.sh holds the action allow-list)
#   provision            env lines on stdin -> ~/app/provision.sh
# Anything else exits 64. Every word is matched by a whole-string regex and passed as its own argv
# entry with exec; nothing from the client is ever evaluated by a shell.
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
  exec env -i HOME=/home/academy USER=academy LOGNAME=academy SHELL=/bin/bash \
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

do_sync() {
  [[ ! -L $APP_DIR ]] || refuse "$APP_DIR is a symlink"
  mkdir -p -- "$APP_DIR"
  local work
  work="$(mktemp -d "$APP_DIR/.sync.XXXXXXXX")"
  # shellcheck disable=SC2064  # expand $work now: it is fixed for this process
  trap "rm -rf -- '$work'" EXIT

  head -c "$((MAX_TAR_BYTES + 1))" >"$work/in.tar"
  local size
  size="$(stat -c %s -- "$work/in.tar")"
  ((size > 0)) || refuse "sync: empty archive on stdin"
  ((size <= MAX_TAR_BYTES)) || refuse "sync: archive larger than $MAX_TAR_BYTES bytes"

  local names types
  names="$(tar --quoting-style=escape -tf "$work/in.tar" 2>/dev/null)" || refuse "sync: not a valid tar archive"
  types="$(tar --quoting-style=escape -tvf "$work/in.tar" 2>/dev/null | cut -c1)" || refuse "sync: not a valid tar archive"
  [[ -n $names ]] || refuse "sync: archive has no members"
  local count
  count="$(grep -c '' <<<"$names")"
  ((count <= MAX_MEMBERS)) || refuse "sync: more than $MAX_MEMBERS members"
  [[ $(grep -c '' <<<"$types") -eq $count ]] || refuse "sync: could not list member types"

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
  tar -xf "$work/in.tar" -C "$work/x" --no-same-owner --no-same-permissions 2>/dev/null ||
    refuse "sync: extraction failed"
  [[ -z $(find "$work/x" ! -type f ! -type d -print -quit) ]] || refuse "sync: archive produced a non-regular file"
  [[ -z $(find "$work/x" -type f -links +1 -print -quit) ]] || refuse "sync: archive produced a hard link"

  # Validate every destination before replacing anything.
  local rel dest parent files=()
  while IFS= read -r -d '' rel; do
    rel="${rel#./}"
    dest="$APP_DIR/$rel"
    parent="$(dirname -- "$dest")"
    if [[ -e $parent || -L $parent ]]; then
      [[ -d $parent && ! -L $parent ]] || refuse "sync: $parent is not a plain directory"
      case "$(realpath -e -- "$parent")/" in
        "$APP_DIR"/*) ;;
        *) refuse "sync: $parent resolves outside $APP_DIR" ;;
      esac
    fi
    if [[ -e $dest || -L $dest ]]; then
      [[ -f $dest && ! -L $dest ]] || refuse "sync: $dest exists and is not a regular file"
    fi
    files+=("$rel")
  done < <(cd "$work/x" && find . -type f -print0)

  for rel in "${files[@]}"; do
    dest="$APP_DIR/$rel"
    mkdir -p -- "$(dirname -- "$dest")"
    mv -f -- "$work/x/$rel" "$dest"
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
