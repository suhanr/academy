#!/usr/bin/env bash
# Tests deploy/bootstrap-root.sh and deploy/entry.sh.
#   - static: shellcheck; every embedded block is byte-identical to its source file; line length;
#     no forbidden operations (docker restarts, upgrades, sshd/sysctl/firewall edits, eval).
#   - in throwaway Ubuntu containers (nginx running, a seeded decoy neighbour site, sshd, a stub
#     certbot and stub apt/dpkg tools): dry run, first run (piped on stdin like the owner's paste),
#     exactly the expected files, real SSH logins with the printed key against the forced command,
#     second run byte-identical, key rotation, and every abort/rollback path.
# Steps that need a real systemd (daemon-reload, linger, cgroup delegation check) run in
# ACADEMY_TEST_MODE and are reported as skipped by the script; apt and certbot are stubs.
# Prints OK and exits 0 only if every check holds. Removes every container and image it creates.
# Optional: BOOTSTRAP_TEST_IMAGE=<prebuilt image> skips the image build (it must contain nginx,
# openssl, iproute2, openssh-client, openssh-server and curl on Ubuntu).
# shellcheck disable=SC2016  # single-quoted strings are run by bash inside the containers
set -euo pipefail

cd "$(dirname "$0")/.."

BOOT="deploy/bootstrap-root.sh"
ENTRY_SRC="deploy/entry.sh"
NGX="deploy/nginx"
BASE_IMAGE="${BOOTSTRAP_TEST_BASE:-ubuntu:26.04}"
PFX="academy-boot-test-$$-$RANDOM"
DOMAIN="academy.suhanurrahman.com"
SA="/etc/nginx/sites-available/zz-$DOMAIN"
SE="/etc/nginx/sites-enabled/zz-$DOMAIN"
SN_REALIP="/etc/nginx/snippets/academy-cloudflare-realip.conf"
SN_LOCK="/etc/nginx/snippets/academy-origin-lock.conf"
ROOTS="/etc/nginx /home /usr/local/lib /etc/passwd /etc/group /etc/shadow /etc/gshadow /etc/subuid /etc/subgid"
ROOTS="$ROOTS /etc/systemd/system /var/www /etc/letsencrypt /t/pkg/installed"
DOCKER_CE_VERSION="5:29.8.0-1~ubuntu.26.04~resolute"

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}
step() { printf '== %s\n' "$*"; }

TMP="$(mktemp -d)"
CONTAINERS=()
IMAGE="${BOOTSTRAP_TEST_IMAGE:-}"
BUILT_IMAGE=""
cleanup() {
  local c
  for c in "${CONTAINERS[@]}"; do docker rm -f "$c" >/dev/null 2>&1 || true; done
  [[ -z $BUILT_IMAGE ]] || docker rmi -f "$BUILT_IMAGE" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

[ -f "$BOOT" ] || fail "$BOOT is missing"
[ -f "$ENTRY_SRC" ] || fail "$ENTRY_SRC is missing"
command -v docker >/dev/null || fail "docker is not installed"

# ---------------------------------------------------------------------------------------------
step "static checks"
command -v shellcheck >/dev/null || fail "shellcheck is not installed"
shellcheck "$BOOT" "$ENTRY_SRC" deploy/test-bootstrap.sh || fail "shellcheck findings"

# Regression: an awk that exits early on a pipe from `nginx -T` makes nginx die of SIGPIPE (exit 141 under pipefail),
# which aborted the first real run on the live server. Nothing may read `nginx -T` through an early-exiting reader.
if grep -nE 'nginx -T[^|]*\|[^|]*(exit|head|grep -[a-zA-Z]*q)' "$BOOT" | grep -v '^[0-9]*:[[:space:]]*#' >"$TMP/sigpipe.txt"; then
  cat "$TMP/sigpipe.txt" >&2
  fail "a reader that can exit early is attached to nginx -T (SIGPIPE risk)"
fi

check_block() {
  local name="$1" src="$2" n
  n="$(grep -cx "# BEGIN $name" "$BOOT" || true)"
  [ "$n" = 1 ] || fail "expected exactly one '# BEGIN $name' line in $BOOT, found $n"
  n="$(grep -cx "# END $name" "$BOOT" || true)"
  [ "$n" = 1 ] || fail "expected exactly one '# END $name' line in $BOOT, found $n"
  sed -n "/^# BEGIN $name\$/,/^# END $name\$/p" "$BOOT" | sed '1d;$d' >"$TMP/block-$name"
  cmp -s "$TMP/block-$name" "$src" || fail "embedded block '$name' differs from $src"
}
check_block vhost-http "$NGX/academy.suhanurrahman.com.http.conf"
check_block vhost-full "$NGX/academy.suhanurrahman.com.conf"
check_block cf-realip "$NGX/cloudflare-realip.conf"
check_block origin-lock "$NGX/academy-origin-lock.conf"
check_block entry "$ENTRY_SRC"

long="$(awk 'length > 200 { print FILENAME ":" FNR }' "$BOOT" "$ENTRY_SRC")"
[ -z "$long" ] || fail "lines longer than 200 characters: $long"
! grep -q $'\r' "$BOOT" || fail "$BOOT contains carriage returns"
! grep -qx 'ACADEMY_BOOTSTRAP_EOF' "$BOOT" || fail "$BOOT contains the paste delimiter as a line"
[ "$(grep -v '^[[:space:]]*$' "$BOOT" | tail -n 1)" = 'main "$@" </dev/null' ] ||
  fail "$BOOT must end with: main \"\$@\" </dev/null (stdin-safe when pasted into bash -s)"
code_only() { grep -vE '^[[:space:]]*#' "$@"; }
! grep -qwE 'eval|source' <<<"$(code_only "$ENTRY_SRC")" || fail "entry.sh must not use eval/source"
! grep -qE 'bash -c|sh -c' <<<"$(code_only "$ENTRY_SRC")" || fail "entry.sh must not run a shell -c"
bad="$(code_only "$BOOT" | grep -nE 'systemctl (restart|stop|start|reload|disable|mask) docker|apt-get (upgrade|dist-upgrade|full-upgrade|remove|purge|autoremove)|"\$APT_GET" (upgrade|dist-upgrade|remove|purge)|sshd_config|sysctl -w|ufw |iptables|nft |eval ' || true)"
[ -z "$bad" ] || fail "forbidden operation in $BOOT: $bad"
grep -qF 'line="command=\"$ENTRY\",restrict $(cat -- "$KEY_FILE.pub")"' "$BOOT" ||
  fail "authorized_keys line must be command=\"\$ENTRY\",restrict <pubkey>"

# ---------------------------------------------------------------------------------------------
step "test image"
if [ -z "$IMAGE" ]; then
  docker image inspect "$BASE_IMAGE" >/dev/null 2>&1 || docker pull -q "$BASE_IMAGE" >/dev/null
  mkdir -p "$TMP/img"
  cat >"$TMP/img/Dockerfile" <<EOF
FROM $BASE_IMAGE
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
    nginx openssl iproute2 openssh-client openssh-server curl ca-certificates >/dev/null && rm -rf /var/lib/apt/lists/*
EOF
  BUILT_IMAGE="$PFX-image"
  proxy_args=()
  for v in http_proxy https_proxy HTTP_PROXY HTTPS_PROXY no_proxy NO_PROXY; do
    [ -z "${!v:-}" ] || proxy_args+=(--build-arg "$v")
  done
  docker build -q --network host "${proxy_args[@]}" -t "$BUILT_IMAGE" "$TMP/img" >/dev/null ||
    fail "could not build the test image"
  IMAGE="$BUILT_IMAGE"
fi

# Files copied into every container at /t.
mkdir -p "$TMP/t/stub" "$TMP/t/pkg/installed" "$TMP/t/pkg/available"
cp "$BOOT" "$TMP/t/bootstrap-root.sh"
cp "$ENTRY_SRC" "$TMP/t/entry.sh"

cat >"$TMP/t/stub/certbot" <<'EOF'
#!/bin/bash
# Stub certbot: logs its arguments; /t/certbot.mode = ok (self-signed cert) | fail | badcert.
printf '%s\n' "$*" >>/t/certbot.log
mode="$(cat /t/certbot.mode 2>/dev/null || echo ok)"
[ "$mode" != fail ] || { echo "stub certbot: simulated failure" >&2; exit 1; }
d=/etc/letsencrypt/live/academy.suhanurrahman.com
mkdir -p "$d"
if [ "$mode" = badcert ]; then
  echo garbage >"$d/fullchain.pem"; echo garbage >"$d/privkey.pem"
else
  openssl req -x509 -newkey rsa:2048 -nodes -subj /CN=academy.suhanurrahman.com -days 2 \
    -keyout "$d/privkey.pem" -out "$d/fullchain.pem" 2>/dev/null
fi
EOF

cat >"$TMP/t/stub/dpkg-query" <<'EOF'
#!/bin/bash
# Stub dpkg-query -W -f=<fmt> <pkg> backed by /t/pkg/installed/<pkg> (content: version).
fmt=""; pkg=""
for a in "$@"; do case "$a" in -W) ;; -f=*) fmt="${a#-f=}" ;; *) pkg="$a" ;; esac; done
f="/t/pkg/installed/$pkg"
[ -f "$f" ] || { echo "dpkg-query: no packages found matching $pkg" >&2; exit 1; }
case "$fmt" in
  '${Status}') printf 'install ok installed' ;;
  '${Version}') tr -d '\n' <"$f" ;;
esac
EOF

cat >"$TMP/t/stub/apt-cache" <<'EOF'
#!/bin/bash
# Stub apt-cache madison <pkg> backed by /t/pkg/available/<pkg> (one version per line).
[ "$1" = madison ] || exit 1
f="/t/pkg/available/$2"
[ -f "$f" ] || exit 0
while IFS= read -r v; do printf ' %s | %s | https://example.invalid stub/stable amd64 Packages\n' "$2" "$v"; done <"$f"
EOF

cat >"$TMP/t/stub/apt-get" <<'EOF'
#!/bin/bash
# Stub apt-get: logs every call; "update" applies /t/pkg/after-update/*; "-s install" prints Inst
# lines for packages not installed plus /t/pkg/simextra; "install" marks packages installed.
printf '%s\n' "$*" >>/t/apt.log
sim=0; cmd=""; pkgs=()
while (($#)); do
  case "$1" in
    -s) sim=1 ;;
    -o) shift ;;
    -*) ;;
    update | install) cmd="$1" ;;
    *) pkgs+=("$1") ;;
  esac
  shift
done
if [ "$cmd" = update ]; then
  [ ! -d /t/pkg/after-update ] || cp /t/pkg/after-update/* /t/pkg/available/
  exit 0
fi
[ "$cmd" = install ] || exit 100
for p in "${pkgs[@]}"; do
  name="${p%%=*}"; ver="${p#*=}"; [ "$ver" != "$p" ] || ver="$(head -n 1 "/t/pkg/available/$name")"
  if [ "$sim" = 1 ]; then
    [ -f "/t/pkg/installed/$name" ] || printf 'Inst %s (%s stub [amd64])\n' "$name" "$ver"
  else
    printf '%s\n' "$ver" >"/t/pkg/installed/$name"
    printf '%s %s %s\n' "$DEBIAN_FRONTEND" "$NEEDRESTART_MODE" "$NEEDRESTART_SUSPEND" >/t/apt.env
  fi
done
[ "$sim" = 0 ] || cat /t/pkg/simextra 2>/dev/null || true
EOF

cat >"$TMP/t/snap.sh" <<'EOF'
#!/bin/bash
# Prints one line per path under the given roots: type, path, mode, owner, content hash / link
# target (no timestamps), sorted.
for r in "$@"; do
  if [ ! -e "$r" ] && [ ! -L "$r" ]; then echo "ABSENT $r"; continue; fi
  find "$r" -xdev \( -type f -o -type l -o -type d \) -print0 2>/dev/null | sort -z |
    while IFS= read -r -d '' p; do
      if [ -L "$p" ]; then echo "L $p -> $(readlink "$p") $(stat -c '%U:%G' "$p")"
      elif [ -d "$p" ]; then echo "D $p $(stat -c '%a %U:%G' "$p")"
      else echo "F $p $(stat -c '%a %U:%G' "$p") $(sha256sum <"$p" | cut -c1-64)"; fi
    done
done
EOF

cat >"$TMP/t/setup.sh" <<EOF
#!/bin/bash
# Seeds a box that looks like the shared host: Ubuntu's default site (default_server on 80),
# a decoy neighbour on 80 and 443 without default_server, an unrelated site on 8081 whose name
# sorts after ours, sshd with host keys, root's docker-ce (stub dpkg), nginx running.
set -euo pipefail
chmod +x /t/stub/* /t/*.sh
sed -i '/listen \[::\]/d' /etc/nginx/sites-available/default   # the sandbox has no IPv6
mkdir -p /etc/ssl/decoy
openssl req -x509 -newkey rsa:2048 -nodes -subj /CN=decoy.example -days 2 \
  -keyout /etc/ssl/decoy/key.pem -out /etc/ssl/decoy/cert.pem 2>/dev/null
cat >/etc/nginx/sites-available/decoy.example <<'SITE'
# decoy neighbour (stands in for the existing sites): no default_server
server {
    listen 80;
    server_name decoy.example;
    return 200 "decoy-site host=[\$host]\n";
}
server {
    listen 443 ssl;
    server_name decoy.example;
    ssl_certificate /etc/ssl/decoy/cert.pem;
    ssl_certificate_key /etc/ssl/decoy/key.pem;
    return 200 "decoy-site-tls host=[\$host]\n";
}
SITE
ln -s /etc/nginx/sites-available/decoy.example /etc/nginx/sites-enabled/decoy.example
cat >/etc/nginx/sites-available/zzz-extra.example <<'SITE'
server {
    listen 8081;
    server_name extra.example;
    return 200 "extra\n";
}
SITE
ln -s /etc/nginx/sites-available/zzz-extra.example /etc/nginx/sites-enabled/zzz-extra.example
ssh-keygen -A >/dev/null
mkdir -p /run/sshd
/usr/sbin/sshd
printf '%s\n' '$DOCKER_CE_VERSION' >/t/pkg/installed/docker-ce
printf '%s\n' '5:29.9.3-1~ubuntu.26.04~resolute' '$DOCKER_CE_VERSION' >/t/pkg/available/docker-ce-rootless-extras
echo '1:4.17.4-2ubuntu1' >/t/pkg/available/uidmap
echo '1.16.2-2ubuntu4' >/t/pkg/available/dbus-user-session
echo '1.3.1-1ubuntu1' >/t/pkg/available/slirp4netns
nginx
EOF

# new_box <name>: starts a seeded container and sets BOX to its name (not via $(...), so the
# CONTAINERS list used by the cleanup trap is updated in this shell).
new_box() {
  BOX="$PFX-$1"
  CONTAINERS+=("$BOX")
  docker run -d --name "$BOX" --hostname box "$IMAGE" sleep infinity >/dev/null
  docker cp "$TMP/t/." "$BOX:/t" >/dev/null
  docker exec "$BOX" bash /t/setup.sh || fail "$1: box setup failed"
}
dx() { docker exec "$@"; }
dxi() { docker exec -i "$@"; }
snap() { dx "$1" bash /t/snap.sh "${@:2}"; }
# shellcheck disable=SC2086  # ROOTS is a space-separated list of fixed paths
snap_all() { snap "$1" $ROOTS; }
# boot <container> [args...]: runs the bootstrap from its file with the test seams; sets OUT and RC.
boot() {
  local c="$1"
  shift
  set +e
  OUT="$(docker exec -e ACADEMY_TEST_MODE=1 -e CERTBOT_BIN=/t/stub/certbot -e APT_GET=/t/stub/apt-get \
    -e APT_CACHE=/t/stub/apt-cache -e DPKG_QUERY=/t/stub/dpkg-query "$c" bash /t/bootstrap-root.sh "$@" 2>&1)"
  RC=$?
  set -e
}
# Same, but piped on stdin to `bash -s` (how the owner pastes it).
boot_stdin() {
  local c="$1"
  shift
  set +e
  OUT="$(docker exec -i -e ACADEMY_TEST_MODE=1 -e CERTBOT_BIN=/t/stub/certbot -e APT_GET=/t/stub/apt-get \
    -e APT_CACHE=/t/stub/apt-cache -e DPKG_QUERY=/t/stub/dpkg-query "$c" bash -s -- "$@" <"$BOOT" 2>&1)"
  RC=$?
  set -e
}
show() { printf '%s\n' "$OUT" | sed 's/^/    | /' >&2; }
expect_rc() {
  [ "$RC" = "$1" ] || {
    show
    fail "$2: exit $RC, expected $1"
  }
}
expect_fail() {
  [ "$RC" != 0 ] || {
    show
    fail "$1: exited 0, expected a failure"
  }
}
expect_out() {
  grep -qF -- "$2" <<<"$OUT" || {
    show
    fail "$1: output lacks: $2"
  }
}
expect_no_out() {
  ! grep -qF -- "$2" <<<"$OUT" || {
    show
    fail "$1: output must not contain: $2"
  }
}
same_snap() {
  diff "$2" "$3" >"$TMP/diff" || {
    sed 's/^/    | /' "$TMP/diff" >&2
    fail "$1: files changed"
  }
}
nginx_ok() { dx "$1" nginx -t >/dev/null 2>&1 || fail "$2: nginx -t fails afterwards"; }
wait_port_3100() {
  local _
  for _ in $(seq 1 50); do
    [ -z "$(dx "$M" ss -H -ltn 'sport = :3100')" ] || return 0
    sleep 0.1
  done
  fail "test listener on port 3100 did not start"
}
kill_listener() {
  dx "$M" bash -c 'for p in /proc/[0-9]*; do [ "$(cat "$p/comm" 2>/dev/null)" != perl ] || kill "${p#/proc/}"; done'
  local _
  for _ in $(seq 1 50); do
    [ -n "$(dx "$M" ss -H -ltn 'sport = :3100')" ] || return 0
    sleep 0.1
  done
  fail "test listener on port 3100 did not stop"
}
curl_in() { dx "$1" curl -sS -m 5 "${@:2}"; }

sha() { sha256sum <"$1" | cut -c1-64; }
H_FULL="$(sha "$NGX/academy.suhanurrahman.com.conf")"
H_REALIP="$(sha "$NGX/cloudflare-realip.conf")"
H_LOCK="$(sha "$NGX/academy-origin-lock.conf")"

# ---------------------------------------------------------------------------------------------
step "dry run changes nothing"
new_box main
M="$BOX"
snap_all "$M" >"$TMP/m0"
snap "$M" /tmp /root >"$TMP/m0tmp"
boot "$M" --dry-run
expect_rc 0 "dry run"
expect_out "dry run" "DRY RUN: nothing was changed"
expect_out "dry run" "[dry-run] would: create user academy"
expect_out "dry run" "[dry-run] would: install uidmap dbus-user-session slirp4netns docker-ce-rootless-extras=$DOCKER_CE_VERSION"
expect_out "dry run" "200.234.46.56 ssh-ed25519 "
expect_no_out "dry run" "-----BEGIN OPENSSH PRIVATE KEY-----"
snap_all "$M" >"$TMP/m1"
snap "$M" /tmp /root >"$TMP/m1tmp"
same_snap "dry run" "$TMP/m0" "$TMP/m1"
same_snap "dry run (/tmp, /root)" "$TMP/m0tmp" "$TMP/m1tmp"
dx "$M" bash -c '[ ! -e /t/apt.log ] || ! grep -v -e "^-s " -e " -s " /t/apt.log | grep -q .' ||
  fail "dry run ran a real apt-get command: $(dx "$M" cat /t/apt.log)"
dx "$M" test ! -e /t/certbot.log || fail "dry run ran certbot"

# ---------------------------------------------------------------------------------------------
step "first run (pasted on stdin) succeeds and creates exactly the expected files"
boot_stdin "$M" --host 127.0.0.1
expect_rc 0 "first run"
printf '%s\n' "$OUT" >"$TMP/first.out"
expect_out "first run" "TEST MODE"
expect_out "first run" "skipped (test mode)"
expect_out "first run" "port 80: explicit default_server in /etc/nginx/sites-enabled/default"
expect_out "first run" "port 443: no default_server; nginx uses the first loaded server: /etc/nginx/sites-enabled/decoy.example"
expect_out "first run" "WARNING: sites-enabled/zzz-extra.example loads after our vhost"
snap_all "$M" >"$TMP/m2"
diff "$TMP/m1" "$TMP/m2" | grep '^[<>]' | grep -E ' /etc/nginx/' >"$TMP/nginx-diff" || true
cat >"$TMP/nginx-expect" <<EOF
> F $SN_LOCK 644 root:root $H_LOCK
> F $SN_REALIP 644 root:root $H_REALIP
> F $SA 644 root:root $H_FULL
> L $SE -> $SA root:root
EOF
sort "$TMP/nginx-diff" >"$TMP/nginx-diff.s"
sort "$TMP/nginx-expect" >"$TMP/nginx-expect.s"
diff "$TMP/nginx-expect.s" "$TMP/nginx-diff.s" >&2 || fail "first run: /etc/nginx changes differ from exactly our four paths"
grep -qxF "D /var/www/certbot-academy 755 root:root" "$TMP/m2" || fail "first run: webroot missing"
grep -qxF "D /usr/local/lib/academy 755 root:root" "$TMP/m2" || fail "first run: /usr/local/lib/academy not root 755"
grep -qxF "F /usr/local/lib/academy/entry.sh 755 root:root $(sha "$ENTRY_SRC")" "$TMP/m2" ||
  fail "first run: entry.sh not installed root:root 755 with the repo content"
grep -qxF "D /home/academy 700 academy:academy" "$TMP/m2" || fail "first run: home not 700 academy"
grep -qxF "D /home/academy/.ssh 700 academy:academy" "$TMP/m2" || fail "first run: ~/.ssh not 700 academy"
grep -qE "^F /home/academy/.ssh/authorized_keys 600 academy:academy " "$TMP/m2" || fail "first run: authorized_keys not 600 academy"
grep -qxF "D /home/academy/app 700 academy:academy" "$TMP/m2" || fail "first run: ~/app not 700 academy"
UID_A="$(dx "$M" id -u academy)"
dx "$M" grep -qx 'Delegate=cpu cpuset io memory pids' "/etc/systemd/system/user@$UID_A.service.d/delegate.conf" ||
  fail "first run: delegation drop-in missing"
[ "$(dx "$M" passwd -S academy | awk '{print $2}')" = L ] || fail "academy password is not locked"
[ "$(dx "$M" id -nG academy)" = academy ] || fail "academy is in extra groups: $(dx "$M" id -nG academy)"
[ "$(dx "$M" getent passwd academy | cut -d: -f6-7)" = "/home/academy:/bin/sh" ] ||
  fail "academy home/shell wrong (want /home/academy:/bin/sh): $(dx "$M" getent passwd academy)"
dx "$M" grep -qE '^academy:[0-9]+:65536$' /etc/subuid || fail "no subuid range for academy"
dx "$M" grep -qE '^academy:[0-9]+:65536$' /etc/subgid || fail "no subgid range for academy"
AK="$(dx "$M" cat /home/academy/.ssh/authorized_keys)"
[ "$(grep -c '' <<<"$AK")" = 1 ] || fail "authorized_keys should hold exactly one line"
grep -qE '^command="/usr/local/lib/academy/entry\.sh",restrict ssh-ed25519 [A-Za-z0-9+/]+=* academy-deploy$' <<<"$AK" ||
  fail "authorized_keys line has the wrong shape: $AK"
grep -q -- "--no-install-recommends -o DPkg::Lock::Timeout=120 uidmap dbus-user-session slirp4netns docker-ce-rootless-extras=$DOCKER_CE_VERSION" \
  <(dx "$M" cat /t/apt.log) || fail "apt install not pinned to docker-ce's version: $(dx "$M" cat /t/apt.log)"
[ "$(dx "$M" cat /t/apt.env)" = "noninteractive l 1" ] ||
  fail "apt did not run with DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l NEEDRESTART_SUSPEND=1: $(dx "$M" cat /t/apt.env)"
! dx "$M" grep -qE '^(update|upgrade)' /t/apt.log || fail "apt-get update/upgrade ran although packages were available"
CB="$(dx "$M" cat /t/certbot.log)"
[ "$(grep -c '' <<<"$CB")" = 1 ] || fail "certbot should run exactly once"
for a in "certonly --webroot -w /var/www/certbot-academy -d $DOMAIN --cert-name $DOMAIN" "--non-interactive" "--agree-tos" \
  "--keep-until-expiring" "--register-unsafely-without-email"; do
  grep -qF -- "$a" <<<"$CB" || fail "certbot args lack '$a': $CB"
done
nginx_ok "$M" "first run"
# Live checks against the reloaded nginx: neighbours untouched, ours active.
grep -qx 'decoy-site host=\[decoy.example\]' <<<"$(curl_in "$M" -H 'Host: decoy.example' http://127.0.0.1/)" ||
  fail "decoy site no longer answers on 80"
grep -q 'Welcome to nginx' <<<"$(curl_in "$M" -H 'Host: unknown.example' http://127.0.0.1/)" || fail "default site no longer default on 80"
grep -q '^decoy-site-tls' <<<"$(curl_in "$M" -k https://127.0.0.1/)" || fail "no-SNI/bare-IP 443 is not served by the neighbour"
[ "$(curl_in "$M" -o /dev/null -w '%{http_code} %{redirect_url}' -H "Host: $DOMAIN" http://127.0.0.1/x)" = \
  "301 https://$DOMAIN/x" ] || fail "full vhost not active on 80 (no redirect)"
set +e
dx "$M" curl -sk -m 5 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/" >/dev/null 2>&1
lock_rc=$?
set -e
[ "$lock_rc" = 52 ] || [ "$lock_rc" = 56 ] || [ "$lock_rc" = 35 ] || fail "origin lock not active on 443 (curl rc $lock_rc)"
# Key material: printed once with the known_hosts line, and gone from disk.
sed -n '/^-----BEGIN OPENSSH PRIVATE KEY-----$/,/^-----END OPENSSH PRIVATE KEY-----$/p' "$TMP/first.out" >"$TMP/key1"
grep -q 'END OPENSSH PRIVATE KEY' "$TMP/key1" || fail "private key was not printed"
grep -qF "BEGIN ACADEMY DEPLOY PRIVATE KEY" "$TMP/first.out" || fail "private key markers missing"
chmod 600 "$TMP/key1"
KH_EXPECT="127.0.0.1 $(dx "$M" awk '{print $1" "$2}' /etc/ssh/ssh_host_ed25519_key.pub)"
grep -qxF "$KH_EXPECT" "$TMP/first.out" || fail "SSH_KNOWN_HOSTS line missing or wrong (want: $KH_EXPECT)"
left="$(dx "$M" bash -c 'grep -rlsF "OPENSSH PRIVATE KEY" /root /home /tmp /var /etc /usr/local /run 2>/dev/null | grep -v "^/etc/ssh/ssh_host_" || true')"
[ -z "$left" ] || fail "private key material left on disk: $left"
[ -z "$(dx "$M" bash -c 'ls -d /tmp/academy-bootstrap.* 2>/dev/null || true')" ] || fail "bootstrap temp dir left behind"

# ---------------------------------------------------------------------------------------------
step "forced command over real SSH: only the allow-listed grammar runs, never a shell"
dx "$M" mkdir -p /t/client
docker cp "$TMP/key1" "$M:/t/client/key1" >/dev/null
dx "$M" bash -c 'chmod 600 /t/client/key1; echo "$1" >/t/client/kh' _ "$KH_EXPECT"
[ "$(dx "$M" ssh-keygen -y -f /t/client/key1 | cut -d' ' -f2)" = "$(awk '{print $3}' <<<"$AK")" ] ||
  fail "printed private key does not match the installed public key"
# sshc <key> [command] (stdin passed through); sets RC and OUT.
SSH_OPTS=()
sshc() {
  local key="$1"
  shift
  set +e
  OUT="$(docker exec -i "$M" ssh -T "${SSH_OPTS[@]}" -i "/t/client/$key" -o BatchMode=yes -o IdentitiesOnly=yes \
    -o UserKnownHostsFile=/t/client/kh -o StrictHostKeyChecking=yes -o ConnectTimeout=5 academy@127.0.0.1 "$@" 2>&1)"
  RC=$?
  set -e
}
# Deliver stub scripts with a real sync, next to pre-existing state files that must survive.
dx "$M" runuser -u academy -- bash -c 'cd /home/academy/app && echo SECRET=1 >.env && echo img1 >.current-image &&
  echo img0 >.previous-image && chmod 600 .env'
mkdir -p "$TMP/good/nginx"
for s in remote-deploy.sh ops.sh provision.sh; do
  cat >"$TMP/good/$s" <<'EOF'
#!/bin/bash
{ printf '%s argc=%s' "${0##*/}" "$#"; printf ' [%s]' "$@"; printf ' ssh_cmd=[%s]' "${SSH_ORIGINAL_COMMAND-unset}"
  if [ "${0##*/}" = provision.sh ]; then printf ' stdin=[%s]' "$(cat)"; fi; echo; } >>/home/academy/stub.log
EOF
done
echo 'services: {}' >"$TMP/good/docker-compose.yml"
echo '# nested' >"$TMP/good/nginx/a.conf"
tar -C "$TMP/good" -cf "$TMP/good.tar" .
sshc key1 sync <"$TMP/good.tar"
expect_rc 0 "sync of a good deploy tree"
for f in remote-deploy.sh ops.sh provision.sh docker-compose.yml nginx/a.conf; do
  dxi "$M" cmp -s "/home/academy/app/$f" - <"$TMP/good/$f" || fail "sync did not install $f"
done
[ "$(dx "$M" cat /home/academy/app/.env /home/academy/app/.current-image /home/academy/app/.previous-image)" = \
  $'SECRET=1\nimg1\nimg0' ] || fail "sync touched .env/.current-image/.previous-image"
[ "$(dx "$M" stat -c '%U %a' /home/academy/app/.env)" = "academy 600" ] || fail ".env mode/owner changed by sync"
[ -z "$(dx "$M" find /home/academy/app -maxdepth 1 -name '.sync.*')" ] || fail "sync left its work dir behind"

# Hostile tar archives.
mkdir -p "$TMP/h/sub" "$TMP/h/links" "$TMP/h/hard" "$TMP/h/fifo" "$TMP/h/dot"
echo evil >"$TMP/h/evil"
(cd "$TMP/h/sub" && tar -cPf "$TMP/dotdot.tar" ../evil)
tar -cPf "$TMP/abs.tar" "$TMP/h/evil"
ln -s /etc/passwd "$TMP/h/links/passwd"
tar -C "$TMP/h/links" -cf "$TMP/symlink.tar" .
echo x >"$TMP/h/hard/a"
ln "$TMP/h/hard/a" "$TMP/h/hard/b"
tar -C "$TMP/h/hard" -cf "$TMP/hardlink.tar" .
mkfifo "$TMP/h/fifo/p"
tar -C "$TMP/h/fifo" -cf "$TMP/fifo.tar" .
echo 'SECRET=stolen' >"$TMP/h/dot/.env"
tar -C "$TMP/h/dot" -cf "$TMP/dotenv.tar" .
tar -cPf "$TMP/nested.tar" --transform 's,^,nginx/../../,' -C "$TMP/h" evil
grep -qx 'nginx/../../evil' <<<"$(tar -tf "$TMP/nested.tar" 2>/dev/null)" || fail "fixture: nested.tar does not hold nginx/../../evil"
grep -qx '../evil' <<<"$(tar -tf "$TMP/dotdot.tar" 2>/dev/null)" || fail "fixture: dotdot.tar does not hold ../evil"
grep -q '^/' <<<"$(tar -tf "$TMP/abs.tar" 2>/dev/null)" || fail "fixture: abs.tar does not hold an absolute name"
printf 'not a tar archive\n' >"$TMP/garbage.tar"
: >"$TMP/empty.tar"
# Compressed archives (GNU tar would auto-detect them on a file), more than 50 MiB of members
# (sparse, so the archive itself is tiny), more than 500 members, and a truncated archive.
for z in gzip xz bzip2; do "$z" -c "$TMP/good.tar" >"$TMP/$z.tar"; done
mkdir -p "$TMP/h/sparse" "$TMP/h/many"
truncate -s 60M "$TMP/h/sparse/big"
tar -C "$TMP/h/sparse" --sparse -cf "$TMP/oversize.tar" .
[ "$(stat -c %s "$TMP/oversize.tar")" -lt 1048576 ] || fail "fixture: oversize.tar should be small"
for i in $(seq 1 501); do : >"$TMP/h/many/f$i"; done
tar -C "$TMP/h/many" -cf "$TMP/many.tar" .
head -c 1100 "$TMP/good.tar" >"$TMP/truncated.tar"
snap "$M" /home /tmp >"$TMP/e0"
for t in dotdot abs symlink hardlink fifo dotenv nested garbage empty gzip xz bzip2 oversize many truncated; do
  sshc key1 sync <"$TMP/$t.tar"
  expect_rc 64 "sync with $t.tar"
done
snap "$M" /home /tmp >"$TMP/e1"
same_snap "refused sync archives" "$TMP/e0" "$TMP/e1"
[ -z "$(dx "$M" find / -xdev -name evil -newer /t/setup.sh 2>/dev/null)" ] || fail "a refused sync wrote a file named evil"

# A symlink inside ~/app must not let sync write through it (app/lnk -> ~/.ssh, member lnk/sub/f).
dx "$M" runuser -u academy -- ln -s /home/academy/.ssh /home/academy/app/lnk
mkdir -p "$TMP/h/via/lnk/sub" "$TMP/h/via2/lnk"
echo pwned >"$TMP/h/via/lnk/sub/f"
echo pwned >"$TMP/h/via2/lnk/authorized_keys"
tar -C "$TMP/h/via" -cf "$TMP/via.tar" .
tar -C "$TMP/h/via2" -cf "$TMP/via2.tar" .
snap "$M" /home/academy/.ssh >"$TMP/k0"
for t in via via2; do
  sshc key1 sync <"$TMP/$t.tar"
  expect_rc 64 "sync through a symlinked ~/app/lnk ($t.tar)"
done
snap "$M" /home/academy/.ssh >"$TMP/k1"
same_snap "sync through a symlink" "$TMP/k0" "$TMP/k1"
dx "$M" rm /home/academy/app/lnk

# A directory member with mode 000 is normalised (no stuck work dir); nothing is left behind.
# Built with python's tarfile so the test also works as a non-root user (tar(1) cannot open a mode-000 directory).
python3 - "$TMP/mode000.tar" <<'PY'
import io, sys, tarfile
with tarfile.open(sys.argv[1], "w", format=tarfile.USTAR_FORMAT) as t:
    d = tarfile.TarInfo("locked"); d.type = tarfile.DIRTYPE; d.mode = 0o000; t.addfile(d)
    f = tarfile.TarInfo("locked/f"); f.size = 2; f.mode = 0o644; t.addfile(f, io.BytesIO(b"x\n"))
PY
sshc key1 sync <"$TMP/mode000.tar"
expect_rc 0 "sync with a mode-000 directory member"
[ "$(dx "$M" stat -c %a /home/academy/app/locked)" = 700 ] || fail "mode-000 dir member not normalised"
dx "$M" rm -rf /home/academy/app/locked
[ -z "$(dx "$M" find /home/academy/app -maxdepth 1 -name '.sync.*')" ] || fail "sync left a work dir behind"

# Hostile commands: refused with 64, nothing runs.
hostile=(
  'bash -i' 'bash' 'sh -c id' 'cat /etc/passwd' 'id' 'deploy x; id' 'ops status && id' 'ops status; id'
  'ops status | id' 'ops rollback $(id)' 'ops rollback `id`' $'ops status\nid' $'deploy ghcr.io/suhanr/academy:abc1234\nid'
  'deploy ghcr.io/suhanr/academy:abc1234; rm -rf ~' 'deploy ghcr.io/suhanr/academy:abc1234 extra'
  'deploy ghcr.io/evil/academy:abc1234' 'deploy ghcr.io/suhanr/academy:ABC1234' 'deploy ghcr.io/suhanr/academy:abc123'
  "deploy ghcr.io/suhanr/academy:$(printf 'a%.0s' {1..41})" 'deploy ghcr.io/suhanr/academy:abc1234 ' ' ops status'
  'ops  status' 'OPS status' 'ops -rf' 'ops status --help' 'ops status -x' 'ops Status' 'ops status a b'
  'ops rollback ../../etc' 'ops rollback a/b' 'ops rollback a..b' 'ops rollback .hidden' 'ops rollback a*'
  'ops rollback ~' 'ops rollback a\b' 'sync extra' 'sync;id' 'provision now'
  'provision; id' 'scp -t /home/academy' 'rsync --server . /tmp' 'git-upload-pack x' 'internal-sftp'
)
snap "$M" /home /tmp >"$TMP/c0"
for cmd in "${hostile[@]}"; do
  sshc key1 "$cmd" </dev/null
  expect_rc 64 "hostile command $(printf '%q' "$cmd")"
done
sshc key1 </dev/null
expect_rc 64 "login without a command"
snap "$M" /home /tmp >"$TMP/c1"
same_snap "hostile commands" "$TMP/c0" "$TMP/c1"
dx "$M" test ! -e /home/academy/stub.log || fail "a hostile command reached a stub script"

# The login shell is /bin/sh, so rc files in academy's home never run before the forced command.
dx "$M" runuser -u academy -- bash -c 'for f in .bashrc .profile .bash_profile .shrc; do
  echo "touch /home/academy/rc-ran-$f" >"/home/academy/$f"; done'
sshc key1 'id' </dev/null
expect_rc 64 "refused command with planted rc files"
[ -z "$(dx "$M" bash -c 'ls /home/academy/rc-ran-* 2>/dev/null || true')" ] || fail "an rc file ran before the forced command"
dx "$M" rm -f /home/academy/.bashrc /home/academy/.profile /home/academy/.bash_profile /home/academy/.shrc

# -t (pty), -A (agent forwarding) and -N -L (port forwarding) give no shell and no forward.
# With -tt the refused pty makes the client give up (255) or the command is refused (64).
SSH_OPTS=(-tt)
sshc key1 'bash -i' </dev/null
[ "$RC" = 64 ] || [ "$RC" = 255 ] || { show; fail "ssh -tt bash -i: exit $RC"; }
expect_no_out "ssh -tt bash -i" "uid="
SSH_OPTS=(-tt)
sshc key1 'id' </dev/null
[ "$RC" = 64 ] || [ "$RC" = 255 ] || { show; fail "ssh -tt id: exit $RC"; }
expect_no_out "ssh -tt id" "uid="
SSH_OPTS=(-A)
sshc key1 'id' </dev/null
expect_rc 64 "ssh -A id"
expect_no_out "ssh -A id" "uid="
SSH_OPTS=()
dx -d "$M" ssh -N -L 127.0.0.1:9999:127.0.0.1:22 -i /t/client/key1 -o BatchMode=yes -o IdentitiesOnly=yes \
  -o UserKnownHostsFile=/t/client/kh -o StrictHostKeyChecking=yes academy@127.0.0.1
for _ in $(seq 1 50); do [ -z "$(dx "$M" ss -H -ltn 'sport = :9999')" ] || break; sleep 0.1; done
[ -n "$(dx "$M" ss -H -ltn 'sport = :9999')" ] || fail "ssh -N -L did not start its local listener"
banner="$(dx "$M" timeout 5 bash -c 'exec 3<>/dev/tcp/127.0.0.1/9999 && head -c 7 <&3' 2>/dev/null || true)"
[ "$banner" != "SSH-2.0" ] || fail "port forwarding through the deploy key works (got sshd's banner)"
dx "$M" bash -c 'for p in /proc/[0-9]*; do [ "$(cat "$p/comm" 2>/dev/null)" != ssh ] || kill "${p#/proc/}"; done'
dx "$M" test ! -e /home/academy/stub.log || fail "a -t/-A/-L attempt reached a stub script"
set +e
dx "$M" env SSH_ORIGINAL_COMMAND='ops status' /usr/local/lib/academy/entry.sh >/dev/null 2>&1
rc=$?
set -e
[ "$rc" = 64 ] || fail "entry.sh run as root: exit $rc, expected 64"

# Valid commands reach the stub scripts with exactly the validated words, in a clean environment.
REF="ghcr.io/suhanr/academy:0123456789abcdef0123456789abcdef01234567"
sshc key1 "deploy $REF" </dev/null
expect_rc 0 "deploy <ref>"
sshc key1 "ops status" </dev/null
expect_rc 0 "ops status"
sshc key1 "ops rollback abc1234" </dev/null
expect_rc 0 "ops rollback <tag>"
sshc key1 provision <<<"SMTP_URL=x"
expect_rc 0 "provision"
cat >"$TMP/stub-expect" <<EOF
remote-deploy.sh argc=1 [$REF] ssh_cmd=[unset]
ops.sh argc=1 [status] ssh_cmd=[unset]
ops.sh argc=2 [rollback] [abc1234] ssh_cmd=[unset]
provision.sh argc=0 [] ssh_cmd=[unset] stdin=[SMTP_URL=x]
EOF
dx "$M" cat /home/academy/stub.log | diff "$TMP/stub-expect" - >&2 || fail "stub scripts got unexpected arguments"

# ---------------------------------------------------------------------------------------------
step "second run changes nothing (port 3100 held by academy's own process is fine)"
dx "$M" rm -f /t/certbot.log /t/apt.log
dx -d "$M" runuser -u academy -- perl -MIO::Socket::INET -e \
  'my $s = IO::Socket::INET->new(LocalAddr => "127.0.0.1", LocalPort => 3100, Listen => 5, ReuseAddr => 1) or die; sleep 600'
wait_port_3100
snap_all "$M" >"$TMP/s1"
boot "$M" --host 127.0.0.1
expect_rc 0 "second run"
expect_out "second run" "Nothing to change: everything was already in place."
expect_out "second run" "port 3100 is in use by the academy user's own processes"
expect_out "second run" "not generating or printing a new one"
expect_no_out "second run" "-----BEGIN OPENSSH PRIVATE KEY-----"
expect_no_out "second run" "nginx reloaded"
snap_all "$M" >"$TMP/s2"
same_snap "second run" "$TMP/s1" "$TMP/s2"
dx "$M" test ! -e /t/certbot.log || fail "second run ran certbot again"
dx "$M" test ! -e /t/apt.log || fail "second run ran apt-get: $(dx "$M" cat /t/apt.log)"
kill_listener

step "port 3100 used by another user aborts before any change"
dx -d "$M" perl -MIO::Socket::INET -e \
  'my $s = IO::Socket::INET->new(LocalAddr => "127.0.0.1", LocalPort => 3100, Listen => 5, ReuseAddr => 1) or die; sleep 600'
wait_port_3100
boot "$M" --host 127.0.0.1
expect_fail "port in use"
expect_out "port in use" "port 3100 is already in use by another program"
snap_all "$M" >"$TMP/s3"
same_snap "port in use" "$TMP/s1" "$TMP/s3"
kill_listener

step "--rotate-key replaces only our key line"
dx "$M" runuser -u academy -- bash -c 'echo "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOtherKeyOtherKeyOtherKeyOtherKeyOtherKey00 owner-laptop" \
  >>/home/academy/.ssh/authorized_keys'
dx "$M" runuser -u academy -- bash -c 'printf "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAISecondKeySecondKeySecondKeySecondKey0000 \033[31mred-laptop\033]0;title\007\n" \
  >>/home/academy/.ssh/authorized_keys'
boot "$M" --host 127.0.0.1 --rotate-key
expect_rc 0 "rotate"
expect_out "rotate" "holds key lines this script did not add"
expect_out "rotate" "owner-laptop"
expect_out "rotate" "    ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAISecondKey"
! grep -q $'\033' <<<"$OUT" || fail "rotate: a control character from authorized_keys reached the terminal"
expect_out "rotate" "rotating it is NOT enough"
printf '%s\n' "$OUT" | sed -n '/^-----BEGIN OPENSSH PRIVATE KEY-----$/,/^-----END OPENSSH PRIVATE KEY-----$/p' >"$TMP/key2"
grep -q 'END OPENSSH PRIVATE KEY' "$TMP/key2" || fail "rotate: no new private key printed"
AK2="$(dx "$M" cat /home/academy/.ssh/authorized_keys)"
[ "$(grep -c 'academy-deploy$' <<<"$AK2")" = 1 ] || fail "rotate: expected one academy-deploy line"
grep -qx 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOtherKeyOtherKeyOtherKeyOtherKeyOtherKey00 owner-laptop' <<<"$AK2" ||
  fail "rotate: another key was removed"
[ "$AK2" != "$AK" ] || fail "rotate: key unchanged"
[ "$(dx "$M" stat -c '%U %a' /home/academy/.ssh/authorized_keys)" = "academy 600" ] || fail "rotate: authorized_keys mode/owner"
chmod 600 "$TMP/key2"
docker cp "$TMP/key2" "$M:/t/client/key2" >/dev/null
dx "$M" chmod 600 /t/client/key2
sshc key1 "ops status" </dev/null
expect_rc 255 "old key after rotation"
sshc key2 "ops status" </dev/null
expect_rc 0 "new key after rotation"

step "authorized_keys swapped for a symlink to /etc/shadow: refused, shadow content copied nowhere"
dx "$M" bash -c 'useradd shadowmark && usermod -p SHADOWMARK9f3c2 shadowmark'
dx "$M" runuser -u academy -- bash -c 'cd /home/academy/.ssh && mv authorized_keys ak.saved && ln -s /etc/shadow authorized_keys'
boot "$M" --host 127.0.0.1 --rotate-key
expect_fail "symlinked authorized_keys"
expect_out "symlinked authorized_keys" "is a symlink"
[ -z "$(dx "$M" bash -c 'grep -rlsF SHADOWMARK9f3c2 /home /tmp /root /var/tmp /usr/local /t 2>/dev/null || true')" ] ||
  fail "shadow content was copied somewhere"
[ "$(dx "$M" readlink /home/academy/.ssh/authorized_keys)" = /etc/shadow ] || fail "the planted symlink was modified"
dx "$M" runuser -u academy -- bash -c 'cd /home/academy/.ssh && rm authorized_keys && mv ak.saved authorized_keys'

# ---------------------------------------------------------------------------------------------
step "nginx -t already failing: abort before touching anything"
new_box broken
B="$BOX"
dx "$B" bash -c 'printf "server {\n    listen 8082;\n    bogus_directive on;\n}\n" >/etc/nginx/sites-enabled/broken.example'
snap_all "$B" >"$TMP/b0"
boot "$B"
expect_fail "broken nginx"
expect_out "broken nginx" "nginx -t already fails before any change"
snap_all "$B" >"$TMP/b1"
same_snap "broken nginx" "$TMP/b0" "$TMP/b1"

# ---------------------------------------------------------------------------------------------
step "certbot fails: only our nginx files are removed, decoy byte-identical, nginx healthy"
new_box certfail
C="$BOX"
dx "$C" bash -c 'echo fail >/t/certbot.mode'
snap "$C" /etc/nginx /var/www /etc/letsencrypt >"$TMP/c0"
boot "$C"
expect_fail "certbot failure"
expect_out "certbot failure" "certbot could not get a certificate"
expect_out "certbot failure" "rollback: removed $SE"
expect_out "certbot failure" "rollback: removed $SA"
expect_out "certbot failure" "rollback: removed /var/www/certbot-academy"
expect_out "certbot failure" "BEGIN OPENSSH PRIVATE KEY"
snap "$C" /etc/nginx /var/www /etc/letsencrypt >"$TMP/c1"
same_snap "certbot failure" "$TMP/c0" "$TMP/c1"
nginx_ok "$C" "certbot failure"
grep -qx 'decoy-site host=\[decoy.example\]' <<<"$(curl_in "$C" -H 'Host: decoy.example' http://127.0.0.1/)" ||
  fail "certbot failure: decoy no longer served"
grep -q 'Welcome to nginx' <<<"$(curl_in "$C" -H "Host: $DOMAIN" http://127.0.0.1/)" ||
  fail "certbot failure: our name is not back on the default site (our vhost still active?)"

step "step 7 fails (nginx -t rejects the cert): every nginx path back to its pre-run state"
new_box fullfail
D="$BOX"
dx "$D" bash -c 'echo badcert >/t/certbot.mode'
snap "$D" /etc/nginx /var/www >"$TMP/d0"
boot "$D"
expect_fail "step 7 failure"
expect_out "step 7 failure" "nginx -t failed with the academy files in place"
expect_out "step 7 failure" "delete --cert-name academy.suhanurrahman.com"
snap "$D" /etc/nginx /var/www >"$TMP/d1"
same_snap "step 7 failure" "$TMP/d0" "$TMP/d1"
nginx_ok "$D" "step 7 failure"

step "step 7 fails after an interrupted run left the HTTP-only vhost: that vhost is restored"
new_box resume
E="$BOX"
dx "$E" bash -c "awk '/^# BEGIN vhost-http\$/{f=1;next} /^# END vhost-http\$/{f=0} f' /t/bootstrap-root.sh >$SA &&
  ln -s $SA $SE && mkdir -p /var/www/certbot-academy && nginx -s reload 2>/dev/null && echo badcert >/t/certbot.mode"
dxi "$E" cmp -s "$SA" - <"$NGX/academy.suhanurrahman.com.http.conf" || fail "fixture: http vhost seed differs"
snap "$E" /etc/nginx /var/www >"$TMP/r0"
boot "$E"
expect_fail "resume + step 7 failure"
expect_out "resume + step 7 failure" "rollback: restored $SA to its state before this run"
snap "$E" /etc/nginx /var/www >"$TMP/r1"
same_snap "resume + step 7 failure" "$TMP/r0" "$TMP/r1"
nginx_ok "$E" "resume + step 7 failure"
[ "$(curl_in "$E" -o /dev/null -w '%{http_code}' -H "Host: $DOMAIN" http://127.0.0.1/)" = 404 ] ||
  fail "resume: the restored HTTP-only vhost is not serving"

# ---------------------------------------------------------------------------------------------
step "default server: our vhost would load first on a shared port -> abort before any change"
new_box defserver
F="$BOX"
dx "$F" bash -c 'rm /etc/nginx/sites-enabled/default /etc/nginx/sites-enabled/decoy.example &&
  sed "s/decoy.example/late.example/g" /etc/nginx/sites-available/decoy.example >/etc/nginx/sites-available/zzz-late.example &&
  ln -s /etc/nginx/sites-available/zzz-late.example /etc/nginx/sites-enabled/zzz-late.example && nginx -s reload 2>/dev/null'
snap_all "$F" >"$TMP/f0"
boot "$F"
expect_fail "implicit default (prediction)"
expect_out "implicit default (prediction)" "port 80: every site listening on it loads after zz-academy.suhanurrahman.com"
snap_all "$F" >"$TMP/f1"
same_snap "implicit default (prediction)" "$TMP/f0" "$TMP/f1"

step "default server: a neighbour loaded after sites-enabled (outside it) -> rollback after nginx -t"
new_box defserver2
G="$BOX"
dx "$G" bash -c 'rm /etc/nginx/sites-enabled/default /etc/nginx/sites-enabled/decoy.example && mkdir -p /etc/nginx/late.d &&
  sed "s/decoy.example/late.example/g" /etc/nginx/sites-available/decoy.example >/etc/nginx/late.d/late.conf &&
  sed -i "s#include /etc/nginx/sites-enabled/\*;#&\n\tinclude /etc/nginx/late.d/*.conf;#" /etc/nginx/nginx.conf &&
  grep -q late.d /etc/nginx/nginx.conf && nginx -s reload 2>/dev/null'
snap "$G" /etc/nginx /var/www >"$TMP/g0"
boot "$G"
expect_fail "implicit default (after install)"
expect_out "implicit default (after install)" "it would be the implicit default server on port 80"
snap "$G" /etc/nginx /var/www >"$TMP/g1"
same_snap "implicit default (after install)" "$TMP/g0" "$TMP/g1"
nginx_ok "$G" "implicit default (after install)"

# ---------------------------------------------------------------------------------------------
step "package guards: never add repos, upgrade, remove or touch root's Docker"
new_box pkg
P="$BOX"
snap_all "$P" >"$TMP/p0"
dx "$P" bash -c "grep -v -F '$DOCKER_CE_VERSION' /t/pkg/available/docker-ce-rootless-extras >/tmp/x; mv /tmp/x /t/pkg/available/docker-ce-rootless-extras"
boot "$P"
expect_fail "rootless extras at docker-ce's version unavailable"
expect_out "rootless extras unavailable" "not available from the configured apt repositories: docker-ce-rootless-extras=$DOCKER_CE_VERSION"
dx "$P" grep -qx 'update -qq' /t/apt.log || fail "missing package should trigger one apt-get update"
! dx "$P" grep -qv -e '^update -qq$' /t/apt.log || fail "apt-get did more than update: $(dx "$P" cat /t/apt.log)"
dx "$P" bash -c "echo '$DOCKER_CE_VERSION' >>/t/pkg/available/docker-ce-rootless-extras && rm /t/apt.log"
dx "$P" bash -c 'echo "Inst docker-ce [5:29.8.0-1~ubuntu.26.04~resolute] (5:29.9.3-1~ubuntu.26.04~resolute stub [amd64])" >/t/pkg/simextra'
boot "$P"
expect_fail "simulated docker-ce upgrade"
expect_out "simulated docker-ce upgrade" "would change existing packages, refusing"
dx "$P" bash -c 'echo "Remv libfoo1 [1.0]" >/t/pkg/simextra'
boot "$P"
expect_fail "simulated removal"
expect_out "simulated removal" "would change existing packages, refusing"
dx "$P" bash -c 'echo "Inst containerd.io (2.0 stub [amd64])" >/t/pkg/simextra'
boot "$P"
expect_fail "simulated containerd install"
dx "$P" bash -c 'rm /t/pkg/simextra; mv /t/pkg/installed/docker-ce /t/pkg/installed/docker.io'
boot "$P"
expect_fail "docker.io instead of docker-ce"
expect_out "docker.io instead of docker-ce" "comes from Ubuntu's docker.io package"
dx "$P" bash -c 'mv /t/pkg/installed/docker.io /t/pkg/installed/docker-ce'
dx "$P" bash -c '[ ! -e /t/apt.log ] || ! grep -v -e "^-s " -e " -s " /t/apt.log | grep -qE "(^| )install( |\$)"' ||
  fail "a refused package plan still ran apt-get install"
dx "$P" bash -c 'echo "UsePAM no" >/etc/ssh/sshd_config.d/00-test.conf'
boot "$P"
expect_fail "sshd UsePAM no"
expect_out "sshd UsePAM no" "UsePAM no"
dx "$P" rm /etc/ssh/sshd_config.d/00-test.conf
snap_all "$P" >"$TMP/p1"
same_snap "package/sshd guards" "$TMP/p0" "$TMP/p1"
boot "$P" --bogus-flag
expect_rc 64 "unknown option"

echo OK
