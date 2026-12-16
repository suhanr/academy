#!/bin/bash
# academy.suhanurrahman.com: one-time ROOT bootstrap for the shared VPS (additive only).
#
# What it does, each step idempotent (a second run changes nothing):
#   1. preflight (read-only): aborts before any change if `nginx -t` already fails, nginx is not
#      running, certbot is missing, port 3100 is held by anyone but the academy user, one of our
#      own paths exists with content this script did not write, root's Docker is not docker-ce
#      from Docker's apt repository, the rootless packages would upgrade or remove anything, or our
#      vhost would become the implicit default server on a port a neighbour site listens on.
#   2. user `academy`: own group, no extra groups, home /home/academy (mode 700), password locked,
#      login shell /bin/sh (no rc files run before the forced command; debug with
#      `su -s /bin/bash - academy`).
#   3. rootless Docker prerequisites: uidmap, dbus-user-session, slirp4netns and docker-ce-rootless-extras at
#      root's docker-ce version (new packages only), subuid/subgid ranges, cgroup v2 delegation
#      for academy's own systemd instance, `loginctl enable-linger academy`. Root's Docker is
#      never restarted, upgraded or reconfigured. provision.sh (run later as academy through the
#      ops workflow) runs dockerd-rootless-setuptool.sh.
#   4. the forced-command dispatcher /usr/local/lib/academy/entry.sh and an ed25519 deploy key
#      whose authorized_keys line is `command="/usr/local/lib/academy/entry.sh",restrict ...`.
#   5. nginx HTTP-only vhost (ACME challenge only), `nginx -t`, graceful reload.
#   6. certbot certificate for academy.suhanurrahman.com (webroot; this name's lineage only).
#   7. full vhost and the two academy snippets, `nginx -t`, graceful reload.
#   On any failure from step 5 on, every nginx path this run touched is put back exactly as it was
#   before the run (files it created are deleted), nginx is reloaded, and the script exits 1.
#   Steps 2-4 are kept on failure; re-running continues from where it stopped.
# It only ever writes these paths:
#   /etc/nginx/sites-available/zz-academy.suhanurrahman.com
#   /etc/nginx/sites-enabled/zz-academy.suhanurrahman.com (symlink)
#   /etc/nginx/snippets/academy-cloudflare-realip.conf, /etc/nginx/snippets/academy-origin-lock.conf
#   /var/www/certbot-academy/, /usr/local/lib/academy/entry.sh,
#   /etc/systemd/system/user@<academy uid>.service.d/delegate.conf, /home/academy/...,
#   the academy entries in /etc/passwd, /etc/group, /etc/shadow, /etc/subuid, /etc/subgid,
#   /var/lib/systemd/linger/academy (via loginctl), packages via apt, and certbot's own files for
#   this one name. Other nginx files are only read by nginx itself (`nginx -t`, `nginx -T`) and
#   listed (names in sites-enabled). sshd's config, the firewall and sysctl are never touched.
#
# How to run (as root on the server, e.g. in the provider's browser terminal), non-interactive:
#   cat > /root/academy-bootstrap.sh <<'ACADEMY_BOOTSTRAP_EOF'
#   (paste this whole file here)
#   ACADEMY_BOOTSTRAP_EOF
#   bash /root/academy-bootstrap.sh --dry-run    # prints what it would do, changes nothing
#   bash /root/academy-bootstrap.sh
# `bash -s -- [options] < file` works too: everything runs inside main(), whose stdin is /dev/null.
#
# Options:
#   --dry-run      run the read-only preflight and print each change it would make; change nothing
#   --rotate-key   replace the existing academy-deploy key line with a new key (other keys stay)
#   --host <h>     host or IP written into the SSH_KNOWN_HOSTS line (default 200.234.46.56)
# Environment: ACADEMY_CERT_EMAIL (certbot registration email; default: none),
#   ACADEMY_SSH_HOST (same as --host). Test seams used by deploy/test-bootstrap.sh only:
#   CERTBOT_BIN, APT_GET, APT_CACHE, DPKG_QUERY, ACADEMY_TEST_MODE=1 (skips systemctl daemon-reload,
#   loginctl enable-linger and the cgroup delegation check, which need a running systemd).
#
# The nginx files and entry.sh are embedded below between "# BEGIN <name>" / "# END <name>" lines
# (names: vhost-http, vhost-full, cf-realip, origin-lock, entry). Their sources are deploy/nginx/*
# and deploy/entry.sh; deploy/test-bootstrap.sh fails if an embedded copy differs by one byte.
set -euo pipefail
export LC_ALL=C
umask 022

readonly DOMAIN=academy.suhanurrahman.com
readonly ACADEMY_USER=academy
readonly ACADEMY_HOME=/home/academy
readonly APP_DIR=/home/academy/app
readonly VHOST_NAME=zz-academy.suhanurrahman.com
readonly NGINX_DIR=/etc/nginx
readonly SITE_AVAIL=$NGINX_DIR/sites-available/$VHOST_NAME
readonly SITE_ENABLED=$NGINX_DIR/sites-enabled/$VHOST_NAME
readonly SNIP_REALIP=$NGINX_DIR/snippets/academy-cloudflare-realip.conf
readonly SNIP_LOCK=$NGINX_DIR/snippets/academy-origin-lock.conf
readonly WEBROOT=/var/www/certbot-academy
readonly CERT_DIR=/etc/letsencrypt/live/$DOMAIN
readonly ENTRY_DIR=/usr/local/lib/academy
readonly ENTRY=$ENTRY_DIR/entry.sh
readonly KEY_COMMENT=academy-deploy
readonly APP_PORT=3100
readonly HOST_KEY_PUB=/etc/ssh/ssh_host_ed25519_key.pub
readonly KEY_BEGIN="=============== BEGIN ACADEMY DEPLOY PRIVATE KEY (SSH_PRIVATE_KEY secret) ==============="
readonly KEY_END="=============== END ACADEMY DEPLOY PRIVATE KEY ==============="

CERTBOT_BIN="${CERTBOT_BIN:-certbot}"
APT_GET="${APT_GET:-apt-get}"
APT_CACHE="${APT_CACHE:-apt-cache}"
DPKG_QUERY="${DPKG_QUERY:-dpkg-query}"
TEST_MODE="${ACADEMY_TEST_MODE:-0}"
SSH_HOST="${ACADEMY_SSH_HOST:-200.234.46.56}"
DRY_RUN=0
ROTATE_KEY=0

# Run state.
WORK_DIR=""
KEY_FILE=""
KEY_PRINTED=0
KEY_INSTALLED=0
ROLLBACK_ARMED=0
NGINX_RELOADED=0
TRACK_PATHS=()
TRACK_STATE=()
PKG_INSTALL=()
DOCKER_CE_VERSION=""
SUMMARY=()

log() { printf '[academy-bootstrap] %s\n' "$*"; }
warn() { printf '[academy-bootstrap] WARNING: %s\n' "$*" >&2; }
die() {
  printf '[academy-bootstrap] ERROR: %s\n' "$*" >&2
  exit 1
}
done_note() { SUMMARY+=("$*"); }

# act "<what>" cmd...: runs cmd, or only prints what it would do under --dry-run.
act() {
  local what="$1"
  shift
  if ((DRY_RUN)); then
    log "[dry-run] would: $what"
    return 0
  fi
  log "$what"
  "$@" || return  # explicit: set -e is off when act itself is called as "act ... || die ..."
  done_note "$what"
}

as_academy() { runuser -u "$ACADEMY_USER" -- "$@"; }
user_exists() { id -u "$ACADEMY_USER" >/dev/null 2>&1; }

# ---------------------------------------------------------------------------------------------
# Embedded files. block <name> prints one file exactly as in the repo (marker lines removed).
# ---------------------------------------------------------------------------------------------
# Source: deploy/nginx/academy.suhanurrahman.com.http.conf
_block_vhost_http() {
  cat <<'ACADEMY_BLOCK_END'
# BEGIN vhost-http
# academy.suhanurrahman.com: HTTP-only vhost, used until the TLS certificate exists.
# Installed as /etc/nginx/sites-available/zz-academy.suhanurrahman.com (and linked from
# sites-enabled under the same name) by the bootstrap; replaced by the full vhost once Certbot
# has issued the certificate. It serves only the ACME HTTP-01 challenge; everything else is 404.
# No default_server, and the zz- name loads it after the existing sites, so it never becomes the
# implicit default server for port 80 (see the full vhost's header).

server {
    listen 80;
    server_name academy.suhanurrahman.com;
    server_tokens off;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot-academy;
        default_type text/plain;
        try_files $uri =404;
    }

    location / {
        return 404;
    }
}
# END vhost-http
ACADEMY_BLOCK_END
}

# Source: deploy/nginx/academy.suhanurrahman.com.conf
_block_vhost_full() {
  cat <<'ACADEMY_BLOCK_END'
# BEGIN vhost-full
# academy.suhanurrahman.com: full vhost (HTTP redirect + HTTPS reverse proxy to the app).
# Installed as /etc/nginx/sites-available/zz-academy.suhanurrahman.com (and linked from
# sites-enabled under the same name), so this file is read inside the http{} block.
# The zz- prefix matters: nginx makes the FIRST server it loads for an address:port the implicit
# default (bare-IP, unknown-Host and no-SNI requests), and sites-enabled loads alphabetically.
# These blocks never declare default_server and must load after the existing sites, so they can
# never become the default for a neighbour (deploy/test-nginx.sh checks this). It needs two snippets the
# bootstrap installs next to it:
#   /etc/nginx/snippets/academy-cloudflare-realip.conf  (set_real_ip_from + CF-Connecting-IP)
#   /etc/nginx/snippets/academy-origin-lock.conf        (Cloudflare ranges for the geo below)
#
# Client IP: the real-IP snippet restores the client address only for peers in Cloudflare's
# ranges; any other peer keeps its own address. The app reads the LAST X-Forwarded-For entry, so
# nginx REPLACES that header with the restored address ($remote_addr) and never appends a
# client-supplied value.
#
# IPv4 listeners only: Cloudflare reaches the origin through its A record (200.234.46.56), and an
# IPv6 listen line would make `nginx -t` fail on a host without IPv6. Add `listen [::]:80;` and
# `listen [::]:443 ssl;` only if an AAAA record for the origin is ever published.

# --- http-level declarations. These names are global to the whole nginx instance, so every
# --- one is academy_-prefixed to avoid colliding with other sites' zones and variables.

# 1 when the TCP peer (before real-IP restore) is a Cloudflare edge address.
geo $realip_remote_addr $academy_from_cloudflare {
    default 0;
    include /etc/nginx/snippets/academy-origin-lock.conf;
}

# Key for the auth limit: the client address for POSTs, empty (= not counted) otherwise.
map $request_method $academy_auth_post_key {
    POST    $binary_remote_addr;
    default "";
}

# Keys are evaluated after real-IP restore, i.e. per real client. One auth budget is shared by
# all five auth paths per address (IPv4 /32, IPv6 /128). Clients behind one CGNAT/office address
# share it; a client with a whole IPv6 prefix could rotate addresses, which the app's own
# per-account limits still cover.
limit_req_zone $binary_remote_addr    zone=academy_general:10m rate=20r/s;
limit_req_zone $academy_auth_post_key zone=academy_auth:10m    rate=10r/m;

server {
    listen 80;
    server_name academy.suhanurrahman.com;
    server_tokens off;

    include /etc/nginx/snippets/academy-cloudflare-realip.conf;

    # Certificate renewals (Certbot webroot).
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot-academy;
        default_type text/plain;
        try_files $uri =404;
    }

    location / {
        return 301 https://academy.suhanurrahman.com$request_uri;
    }
}

server {
    listen 443 ssl;
    server_name academy.suhanurrahman.com;
    server_tokens off;

    ssl_certificate     /etc/letsencrypt/live/academy.suhanurrahman.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/academy.suhanurrahman.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:academy_ssl:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    include /etc/nginx/snippets/academy-cloudflare-realip.conf;

    # Origin lock: only Cloudflare may talk to this origin over HTTPS; close anything else.
    if ($academy_from_cloudflare = 0) {
        return 444;
    }

    client_max_body_size 5m;
    client_header_timeout 15s;
    client_body_timeout 30s;
    send_timeout 60s;
    keepalive_timeout 65s;

    limit_req_status 429;
    limit_req zone=academy_general burst=60 nodelay;

    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Connection "";
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header Forwarded "";
    proxy_set_header CF-Connecting-IP "";
    proxy_hide_header X-Powered-By;
    proxy_connect_timeout 5s;
    proxy_send_timeout 60s;
    proxy_read_timeout 60s;

    # Certbot webroot on 443 as well (redirected challenges), behind the origin lock like the rest.
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot-academy;
        default_type text/plain;
        try_files $uri =404;
    }

    # Auth forms (Next.js server actions POST to the page path): tight per-client POST limit.
    # A location with its own limit_req does not inherit the server one, so repeat it.
    location ~ ^/(login|register|forgot-password|reset-password|verify-email)/?$ {
        limit_req zone=academy_general burst=60 nodelay;
        limit_req zone=academy_auth burst=10 nodelay;
        proxy_pass http://127.0.0.1:3100;
    }

    location / {
        proxy_pass http://127.0.0.1:3100;
    }
}
# END vhost-full
ACADEMY_BLOCK_END
}

# Source: deploy/nginx/cloudflare-realip.conf
_block_cf_realip() {
  cat <<'ACADEMY_BLOCK_END'
# BEGIN cf-realip
# Cloudflare real-IP restore for academy.suhanurrahman.com (server-context include).
# Installed on the server as /etc/nginx/snippets/academy-cloudflare-realip.conf and included
# ONLY inside the academy server blocks, never at http level, so other sites are unaffected.
#
# Trusts Cloudflare's published edge ranges and takes the client address from CF-Connecting-IP.
# A peer outside these ranges keeps its own address, whatever headers it sends.
# Source: https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6
# Fetched: 2026-12-16. Refresh from those URLs when Cloudflare changes them, and keep the list
# identical to academy-origin-lock.conf (deploy/test-nginx.sh checks this).

set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;
set_real_ip_from 2400:cb00::/32;
set_real_ip_from 2606:4700::/32;
set_real_ip_from 2803:f800::/32;
set_real_ip_from 2405:b500::/32;
set_real_ip_from 2405:8100::/32;
set_real_ip_from 2a06:98c0::/29;
set_real_ip_from 2c0f:f248::/32;

real_ip_header CF-Connecting-IP;
# END cf-realip
ACADEMY_BLOCK_END
}

# Source: deploy/nginx/academy-origin-lock.conf
_block_origin_lock() {
  cat <<'ACADEMY_BLOCK_END'
# BEGIN origin-lock
# Cloudflare ranges for the academy origin lock (geo-block body, not a standalone config).
# Installed on the server as /etc/nginx/snippets/academy-origin-lock.conf and included only from
#   geo $realip_remote_addr $academy_from_cloudflare { default 0; include ...; }
# in the academy full vhost; the 443 server closes (444) connections from any other peer.
# Format: one "<cidr> 1;" per line.
# Source: https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6
# Fetched: 2026-12-16. Refresh from those URLs when Cloudflare changes them, and keep the list
# identical to academy-cloudflare-realip.conf (deploy/test-nginx.sh checks this).

173.245.48.0/20 1;
103.21.244.0/22 1;
103.22.200.0/22 1;
103.31.4.0/22 1;
141.101.64.0/18 1;
108.162.192.0/18 1;
190.93.240.0/20 1;
188.114.96.0/20 1;
197.234.240.0/22 1;
198.41.128.0/17 1;
162.158.0.0/15 1;
104.16.0.0/13 1;
104.24.0.0/14 1;
172.64.0.0/13 1;
131.0.72.0/22 1;
2400:cb00::/32 1;
2606:4700::/32 1;
2803:f800::/32 1;
2405:b500::/32 1;
2405:8100::/32 1;
2a06:98c0::/29 1;
2c0f:f248::/32 1;
# END origin-lock
ACADEMY_BLOCK_END
}

# Source: deploy/entry.sh
_block_entry() {
  cat <<'ACADEMY_BLOCK_END'
# BEGIN entry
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
# END entry
ACADEMY_BLOCK_END
}

block() {
  case "$1" in
    vhost-http) _block_vhost_http ;;
    vhost-full) _block_vhost_full ;;
    cf-realip) _block_cf_realip ;;
    origin-lock) _block_origin_lock ;;
    entry) _block_entry ;;
    *) die "internal: unknown block $1" ;;
  esac | sed '1d;$d'
}

# Writes block $1 to root-owned file $2 with mode $3, atomically (temp file in the same dir + mv).
write_block() {
  local name="$1" dest="$2" mode="$3" tmp
  tmp="$(mktemp "$(dirname -- "$dest")/.academy-tmp.XXXXXXXX")"
  block "$name" >"$tmp"
  chown root:root -- "$tmp"
  chmod "$mode" -- "$tmp"
  mv -f -T -- "$tmp" "$dest"
}

same_as_block() { [[ -f $2 && ! -L $2 ]] && cmp -s <(block "$1") "$2"; }

# ---------------------------------------------------------------------------------------------
# Rollback of nginx-side paths (steps 5-7). track() records a path's state before its first
# change in this run; rollback() puts every tracked path back (deletes it if it did not exist).
# ---------------------------------------------------------------------------------------------
track() {
  local p="$1" i
  for i in "${!TRACK_PATHS[@]}"; do
    [[ ${TRACK_PATHS[i]} == "$p" ]] && return 0
  done
  if [[ -e $p || -L $p ]]; then
    local backup="$WORK_DIR/backup.${#TRACK_PATHS[@]}"
    cp -a -- "$p" "$backup"
    TRACK_STATE+=("$backup")
  else
    TRACK_STATE+=("absent")
  fi
  TRACK_PATHS+=("$p")
}

rollback() {
  local i p s
  for ((i = ${#TRACK_PATHS[@]} - 1; i >= 0; i--)); do
    p="${TRACK_PATHS[i]}"
    s="${TRACK_STATE[i]}"
    rm -rf -- "$p"
    if [[ $s == absent ]]; then
      log "rollback: removed $p (created by this run)"
    else
      cp -a -- "$s" "$p"
      log "rollback: restored $p to its state before this run"
    fi
  done
  if ((NGINX_RELOADED)); then
    if nginx -t >/dev/null 2>&1 && nginx -s reload; then
      log "rollback: nginx reloaded with the restored files"
    else
      warn "rollback: nginx -t fails after restoring; nginx was NOT reloaded and keeps its last good config"
    fi
  fi
}

print_private_key() {
  printf '\n%s\n' "$KEY_BEGIN"
  printf 'Copy every line from -----BEGIN OPENSSH PRIVATE KEY----- to -----END OPENSSH PRIVATE KEY-----\n'
  printf '(both included) into the GitHub secret SSH_PRIVATE_KEY. It is shown once and not kept on this server.\n\n'
  cat -- "$KEY_FILE"
  printf '\n%s\n\n' "$KEY_END"
  KEY_PRINTED=1
}

on_exit() {
  local rc=$?
  set +e
  if ((rc != 0 && ROLLBACK_ARMED)); then
    printf '\n' >&2
    warn "a step failed after nginx changes began; restoring every nginx path this run touched"
    rollback
  fi
  if ((KEY_INSTALLED && KEY_PRINTED == 0)); then
    warn "the new deploy key was installed in academy's authorized_keys before the failure; its private half:"
    print_private_key
  elif [[ -n $KEY_FILE && -f $KEY_FILE ]] && ((KEY_PRINTED == 0)); then
    warn "a new deploy key was generated but NOT installed; it is discarded (re-run to get one)"
  fi
  if [[ -n $WORK_DIR && -d $WORK_DIR ]]; then
    find "$WORK_DIR" -type f -exec shred -u -- {} + 2>/dev/null
    rm -rf -- "$WORK_DIR"
  fi
  if ((rc != 0)); then
    printf '\n[academy-bootstrap] FAILED (exit %s). No other site was touched; fix the cause above and re-run.\n' "$rc" >&2
  fi
  exit "$rc"
}

# ---------------------------------------------------------------------------------------------
# nginx config inspection (read-only). Parses `nginx -T` into one line per statement of interest:
#   L <file> <server#> <port> <wild|spec> <default 0|1>   (IPv4 TCP listen of an http server)
#   N <file> <server#> <name>                             (server_name)
# in load order. IPv6, unix and quic listens are skipped (our vhost listens on IPv4 TCP only).
# ---------------------------------------------------------------------------------------------
nginx_statements() {
  nginx -T 2>/dev/null | awk -v OFS='\t' '
    function http_ok(   j) {
      for (j = 1; j < sp; j++) if (stk[j] == "stream" || stk[j] == "mail" || stk[j] == "upstream") return 0
      return 1
    }
    function stmt(   a, h, port, kind, def, j) {
      if (w[1] == "server_name") { for (j = 2; j <= nw; j++) print "N", file, sid[sp], w[j]; return }
      if (w[1] != "listen" || nw < 2) return
      a = w[2]; def = 0
      for (j = 3; j <= nw; j++) {
        if (w[j] == "quic") return
        if (w[j] == "default_server" || w[j] == "default") def = 1
      }
      if (a ~ /^unix:/ || a ~ /^\[/) return
      if (a ~ /^[0-9]+$/) { port = a; kind = "wild" }
      else if (a ~ /:[0-9]+$/) {
        port = a; sub(/^.*:/, "", port); h = a; sub(/:[0-9]+$/, "", h)
        kind = (h == "*" || h == "0.0.0.0") ? "wild" : "spec"
      } else { port = "80"; kind = (a == "*" || a == "0.0.0.0") ? "wild" : "spec" }
      print "L", file, sid[sp], port, kind, def
    }
    /^# configuration file .*:$/ { file = substr($0, 22, length($0) - 22); sp = 0; nw = 0; next }
    {
      line = $0; sub(/#.*/, "", line); gsub(/[{};]/, " & ", line)
      n = split(line, tok, /[ \t]+/)
      for (i = 1; i <= n; i++) {
        t = tok[i]
        if (t == "") continue
        if (t == "{") {
          sp++; stk[sp] = (nw ? w[1] : ""); sid[sp] = 0
          if (stk[sp] == "server" && http_ok()) { nsrv++; sid[sp] = nsrv }
          nw = 0; continue
        }
        if (t == "}") { if (sp > 0) sp--; nw = 0; continue }
        if (t == ";") { if (nw && sp > 0 && sid[sp]) stmt(); nw = 0; continue }
        w[++nw] = t
      }
    }'
}

# Wildcard IPv4 listens on port $1 ("<file> <default>" per line, load order).
listens_on() { nginx_statements | awk -F'\t' -v p="$1" '$1 == "L" && $4 == p && $5 == "wild" { print $2 "\t" $6 }'; }

# True if, in the config nginx would load now, our block is the implicit default server for port
# $1 while some other site also listens there (no default_server anywhere on that port).
our_block_is_default() {
  local port="$1" listens first
  listens="$(listens_on "$port")"
  [[ -n $listens ]] || return 1
  awk -F'\t' '$2 == 1 { found = 1 } END { exit !found }' <<<"$listens" && return 1
  first="$(head -n 1 <<<"$listens" | cut -f1)"
  [[ $first == "$SITE_ENABLED" ]] || return 1
  awk -F'\t' -v me="$SITE_ENABLED" '$1 != me { found = 1 } END { exit !found }' <<<"$listens"
}

# Preflight report for port $1 with our file not counted; dies if our block would load before
# every other server on that port and none of them is default_server.
check_default_server() {
  local port="$1" listens f any_before=0
  listens="$(listens_on "$port" | awk -F'\t' -v me="$SITE_ENABLED" '$1 != me')"
  if [[ -z $listens ]]; then
    log "port $port: no other site listens on it (ours will be the only server there)"
    return 0
  fi
  f="$(awk -F'\t' '$2 == 1 { print $1; exit }' <<<"$listens")"
  if [[ -n $f ]]; then
    log "port $port: explicit default_server in $f (ours can never become the default)"
    return 0
  fi
  log "port $port: no default_server; nginx uses the first loaded server: $(head -n 1 <<<"$listens" | cut -f1)"
  while IFS=$'\t' read -r f _; do
    if [[ $f != "$NGINX_DIR/sites-enabled/"* ]]; then
      any_before=1 # loaded from elsewhere (conf.d, nginx.conf); re-checked after our file exists
    elif [[ ${f##*/} < $VHOST_NAME ]]; then
      any_before=1
    fi
  done <<<"$listens"
  if ((any_before == 0)); then
    die "port $port: every site listening on it loads after $VHOST_NAME and none is default_server, so our" \
      "vhost would become the implicit default for bare-IP/unknown-host traffic. Not changing anything." \
      "The owner can mark one existing site 'default_server' on port $port, then re-run."
  fi
}

# ---------------------------------------------------------------------------------------------
# Packages (read-only helpers)
# ---------------------------------------------------------------------------------------------
pkg_installed() {
  local s
  # shellcheck disable=SC2016  # ${Status} is a dpkg-query format field, not a shell expansion
  s="$("$DPKG_QUERY" -W -f='${Status}' "$1" 2>/dev/null)" || return 1
  [[ $s == "install ok installed" ]]
}
# shellcheck disable=SC2016  # ${Version} is a dpkg-query format field
pkg_version() { "$DPKG_QUERY" -W -f='${Version}' "$1" 2>/dev/null; }
# pkg_available <pkg> [<exact version>]
pkg_available() {
  local versions
  versions="$("$APT_CACHE" madison "$1" 2>/dev/null | awk -F'|' '{ gsub(/ /, "", $2); if ($2 != "") print $2 }')"
  if [[ -n ${2-} ]]; then
    grep -qxF -- "$2" <<<"$versions"
  else
    [[ -n $versions ]]
  fi
}

# Decides PKG_INSTALL. Dies if root's Docker is not docker-ce, or a needed package is unavailable.
plan_packages() {
  local p need=() missing=()
  if pkg_installed docker-ce; then
    DOCKER_CE_VERSION="$(pkg_version docker-ce)"
    log "root's Docker is docker-ce $DOCKER_CE_VERSION (Docker's apt repository); it will not be touched"
  elif pkg_installed docker.io; then
    die "root's Docker comes from Ubuntu's docker.io package, not docker-ce. This script only installs" \
      "docker-ce-rootless-extras matching docker-ce and will not add repositories or change root's Docker." \
      "Stop here and ask for the docker.io variant of the setup."
  else
    die "no docker-ce package is installed (dpkg). The survey expected docker-ce; stop and re-check the server."
  fi
  pkg_installed uidmap || need+=(uidmap)
  pkg_installed dbus-user-session || need+=(dbus-user-session)
  # rootless Docker's network helper; docker-ce-rootless-extras only Recommends it (we install without recommends).
  pkg_installed slirp4netns || need+=(slirp4netns)
  if pkg_installed docker-ce-rootless-extras; then
    local rv
    rv="$(pkg_version docker-ce-rootless-extras)"
    [[ $rv == "$DOCKER_CE_VERSION" ]] ||
      warn "docker-ce-rootless-extras $rv differs from docker-ce $DOCKER_CE_VERSION (left as is)"
  else
    need+=("docker-ce-rootless-extras=$DOCKER_CE_VERSION")
  fi
  ((${#need[@]})) || {
    log "rootless Docker packages are already installed"
    return 0
  }
  for p in "${need[@]}"; do
    if [[ $p == *=* ]]; then pkg_available "${p%%=*}" "${p#*=}" || missing+=("$p"); else pkg_available "$p" || missing+=("$p"); fi
  done
  if ((${#missing[@]})); then
    if ((DRY_RUN)); then
      warn "not in apt's package lists: ${missing[*]} (a real run refreshes the lists once with apt-get update)"
      PKG_INSTALL=("${need[@]}")
      return 0
    fi
    log "refreshing apt's package lists (apt-get update; installs or upgrades nothing)"
    "$APT_GET" update -qq </dev/null || die "apt-get update failed"
    missing=()
    for p in "${need[@]}"; do
      if [[ $p == *=* ]]; then pkg_available "${p%%=*}" "${p#*=}" || missing+=("$p"); else pkg_available "$p" || missing+=("$p"); fi
    done
    ((${#missing[@]} == 0)) ||
      die "not available from the configured apt repositories: ${missing[*]}. Not adding repositories or" \
        "upgrading docker-ce; stop and ask (docker-ce-rootless-extras must match docker-ce $DOCKER_CE_VERSION)."
  fi
  # Simulate first: only brand-new packages may be installed; nothing upgraded, downgraded or removed,
  # and nothing of root's Docker engine touched.
  local sim bad
  sim="$("$APT_GET" -s install --no-install-recommends "${need[@]}" </dev/null 2>&1)" ||
    die "apt-get could not plan the install: $(tail -n 3 <<<"$sim")"
  bad="$(grep -E '^(Remv|Purg) |^Inst [^ ]+ \[|^Inst (docker-ce|docker-ce-cli|containerd\.io|docker-compose-plugin|docker-buildx-plugin) ' \
    <<<"$sim" || true)"
  [[ -z $bad ]] || die "installing ${need[*]} would change existing packages, refusing:"$'\n'"$bad"
  PKG_INSTALL=("${need[@]}")
  log "will install (new packages only): ${PKG_INSTALL[*]}"
}

# ---------------------------------------------------------------------------------------------
# Step 1: preflight (read-only)
# ---------------------------------------------------------------------------------------------
preflight() {
  log "step 1/7: preflight checks (read-only)"
  local c
  for c in nginx ssh-keygen runuser useradd usermod passwd getent cmp shred awk tar; do
    command -v "$c" >/dev/null 2>&1 || die "required command not found: $c"
  done
  command -v "$CERTBOT_BIN" >/dev/null 2>&1 || die "certbot is not installed ($CERTBOT_BIN not found)"
  if [[ $TEST_MODE == 1 ]]; then
    warn "TEST MODE: systemd steps are skipped; never use ACADEMY_TEST_MODE on the real server"
  else
    for c in systemctl loginctl; do command -v "$c" >/dev/null 2>&1 || die "required command not found: $c"; done
  fi

  # nginx must be healthy and running before we touch anything.
  local out pidfile pid
  out="$(nginx -t 2>&1)" || die "nginx -t already fails before any change; fix that first. nginx says:"$'\n'"$out"
  # No early `exit` in awk: it would close the pipe on `nginx -T` (SIGPIPE, exit 141 under pipefail).
  pidfile="$(nginx -T 2>/dev/null | awk '$1 == "pid" && !found { sub(/;$/, "", $2); print $2; found = 1 }')"
  pidfile="${pidfile:-/run/nginx.pid}"
  pid="$(cat -- "$pidfile" 2>/dev/null || true)"
  if ! [[ $pid =~ ^[0-9]+$ ]] || ! kill -0 "$pid" 2>/dev/null; then
    die "nginx is not running (no live pid in $pidfile)"
  fi

  # Our own nginx paths: absent, or exactly what this script writes.
  local legacy
  for legacy in "$NGINX_DIR/sites-available/$DOMAIN" "$NGINX_DIR/sites-enabled/$DOMAIN"; do
    [[ ! -e $legacy && ! -L $legacy ]] || die "$legacy exists (not written by this script); not touching it"
  done
  if [[ -e $SITE_AVAIL || -L $SITE_AVAIL ]]; then
    same_as_block vhost-http "$SITE_AVAIL" || same_as_block vhost-full "$SITE_AVAIL" ||
      die "$SITE_AVAIL exists with content this script did not write; not touching it"
  fi
  if [[ -e $SITE_ENABLED || -L $SITE_ENABLED ]]; then
    local target
    target="$(readlink -- "$SITE_ENABLED" || true)"
    [[ -L $SITE_ENABLED && ($target == "$SITE_AVAIL" || $target == "../sites-available/$VHOST_NAME") ]] ||
      die "$SITE_ENABLED exists but is not our symlink to $SITE_AVAIL; not touching it"
    [[ -f $SITE_AVAIL ]] || die "$SITE_ENABLED points to a missing $SITE_AVAIL"
  fi
  same_or_absent cf-realip "$SNIP_REALIP"
  same_or_absent origin-lock "$SNIP_LOCK"
  [[ ! -e $WEBROOT || (-d $WEBROOT && ! -L $WEBROOT) ]] || die "$WEBROOT exists and is not a plain directory"

  # Nobody else may serve our name.
  local other
  other="$(nginx_statements | awk -F'\t' -v d="$DOMAIN" -v me="$SITE_ENABLED" '$1 == "N" && $4 == d && $2 != me { print $2 }' |
    sort -u)"
  [[ -z $other ]] || die "another nginx file already serves $DOMAIN: $other"

  # Default-server coexistence on the shared ports.
  check_default_server 80
  check_default_server 443
  if [[ -L $SITE_ENABLED ]]; then
    local p
    for p in 80 443; do
      if our_block_is_default "$p"; then warn "port $p: our installed vhost is currently the implicit default server"; fi
    done
  fi
  local f
  for f in "$NGINX_DIR"/sites-enabled/*; do
    [[ -e $f || -L $f ]] || continue
    f="${f##*/}"
    if [[ $f != "$VHOST_NAME" && $f > $VHOST_NAME ]]; then
      warn "sites-enabled/$f loads after our vhost. That is fine while, on every port it shares with us," \
        "a default_server or a site loading before ours stays the default (checked below and after install)"
    fi
  done

  # Port 3100: free, or held by the academy user's own (rootless Docker) processes. The socket
  # owner comes from /proc/net/tcp{,6} (uid column), which needs no access to other processes.
  local owners uid=""
  owners="$(listen_uids "$APP_PORT")"
  if [[ -n $owners ]]; then
    user_exists && uid="$(id -u "$ACADEMY_USER")"
    local o
    for o in $owners; do
      [[ -n $uid && $o == "$uid" ]] || die "port $APP_PORT is already in use by another program (socket owner uid $o); the app needs it"
    done
    log "port $APP_PORT is in use by the academy user's own processes (fine)"
  fi

  # Existing academy user must look like ours.
  if user_exists; then
    local home g
    [[ $(id -u "$ACADEMY_USER") -ne 0 ]] || die "user $ACADEMY_USER has uid 0"
    home="$(getent passwd "$ACADEMY_USER" | cut -d: -f6)"
    [[ $home == "$ACADEMY_HOME" ]] || die "user $ACADEMY_USER exists with home $home (expected $ACADEMY_HOME)"
    [[ -d $home && ! -L $home && $(stat -c %U "$home") == "$ACADEMY_USER" ]] ||
      die "$home is missing, a symlink or not owned by $ACADEMY_USER"
    for g in $(id -nG "$ACADEMY_USER"); do
      case "$g" in
        sudo | admin | wheel | root | adm | docker | lxd | libvirt | disk | shadow | systemd-journal)
          die "user $ACADEMY_USER is in the privileged group '$g'; refusing" ;;
      esac
    done
    local dropin
    dropin="/etc/systemd/system/user@$(id -u "$ACADEMY_USER").service.d/delegate.conf"
    [[ ! -e $dropin ]] || cmp -s <(delegate_conf) "$dropin" ||
      die "$dropin exists with content this script did not write; not touching it"
    [[ ! -L $home/.ssh && ! -L $home/.ssh/authorized_keys ]] || die "$home/.ssh or its authorized_keys is a symlink"
    [[ ! -L $APP_DIR ]] || die "$APP_DIR is a symlink"
  fi

  # Dispatcher directory: ours (root-owned, not writable by others) or absent.
  if [[ -e $ENTRY_DIR || -L $ENTRY_DIR ]]; then
    [[ -d $ENTRY_DIR && ! -L $ENTRY_DIR && $(stat -c '%U' "$ENTRY_DIR") == root ]] ||
      die "$ENTRY_DIR exists but is not a root-owned directory"
    (((8#$(stat -c '%a' "$ENTRY_DIR") & 8#022) == 0)) || die "$ENTRY_DIR is group/other-writable"
  fi

  # sshd: key login must work for a password-locked account; we only read its effective config.
  if command -v sshd >/dev/null 2>&1; then
    local sshd_cfg
    sshd_cfg="$(sshd -T -C "user=$ACADEMY_USER,host=localhost,addr=127.0.0.1" 2>/dev/null || true)"
    if [[ -z $sshd_cfg ]]; then
      warn "could not read sshd's effective config (sshd -T); key login is not pre-checked"
    else
      grep -qx 'usepam no' <<<"$sshd_cfg" &&
        die "sshd has UsePAM no: it would refuse key logins for the password-locked academy account." \
          "Changing sshd is out of scope; stop and ask."
      grep -qx 'pubkeyauthentication no' <<<"$sshd_cfg" && warn "sshd has PubkeyAuthentication no: the deploy key cannot log in"
      grep -qiE '^(allowusers|allowgroups|denyusers|denygroups) ' <<<"$sshd_cfg" &&
        warn "sshd restricts logins (AllowUsers/AllowGroups/DenyUsers/DenyGroups); make sure academy is allowed"
    fi
  else
    warn "sshd not found; key login is not pre-checked"
  fi
  [[ -r $HOST_KEY_PUB ]] || warn "$HOST_KEY_PUB not found; the SSH_KNOWN_HOSTS line cannot be printed"

  plan_packages
  log "preflight passed"
}

# uids owning a listening TCP socket on local port $1 (IPv4 and IPv6), one per line.
listen_uids() {
  local hex f files=()
  hex="$(printf '%04X' "$1")"
  for f in /proc/net/tcp /proc/net/tcp6; do [[ -r $f ]] && files+=("$f"); done
  ((${#files[@]})) || return 0
  awk -v h="$hex" 'FNR > 1 && $4 == "0A" { split($2, a, ":"); if (toupper(a[2]) == h) print $8 }' "${files[@]}" | sort -u
}

same_or_absent() {
  [[ ! -e $2 && ! -L $2 ]] || same_as_block "$1" "$2" ||
    die "$2 exists with content this script did not write; not touching it"
}

delegate_conf() {
  printf '%s\n' \
    "# Written by the academy bootstrap (deploy/bootstrap-root.sh). cgroup v2 controller delegation" \
    "# for the academy user's own systemd instance, so rootless Docker can enforce the containers'" \
    "# memory, pids and cpu limits. Applies to this one user only." \
    "[Service]" \
    "Delegate=cpu cpuset io memory pids"
}

# ---------------------------------------------------------------------------------------------
# Step 2: user
# ---------------------------------------------------------------------------------------------
step_user() {
  log "step 2/7: user $ACADEMY_USER"
  if user_exists; then
    log "user $ACADEMY_USER exists (uid $(id -u "$ACADEMY_USER"))"
  else
    act "create user $ACADEMY_USER (home $ACADEMY_HOME, shell /bin/sh, own group, no other groups)" \
      useradd --create-home --home-dir "$ACADEMY_HOME" --shell /bin/sh --user-group "$ACADEMY_USER"
  fi
  if ((DRY_RUN)) && ! user_exists; then
    log "[dry-run] would: lock its password, set $ACADEMY_HOME to mode 700, create ~/.ssh and ~/app (mode 700)"
    return 0
  fi
  # /bin/sh (dash) reads no rc file for `sh -c`, so nothing in academy's home can run before the
  # forced command (bash would source ~/.bashrc for sshd). Debug login: su -s /bin/bash - academy
  [[ $(getent passwd "$ACADEMY_USER" | cut -d: -f7) == /bin/sh ]] ||
    act "set the login shell of $ACADEMY_USER to /bin/sh" usermod --shell /bin/sh "$ACADEMY_USER"
  [[ $(passwd -S "$ACADEMY_USER" | awk '{ print $2 }') == L ]] ||
    act "lock the password of $ACADEMY_USER (key-only login)" passwd -l "$ACADEMY_USER"
  [[ $(stat -c %a "$ACADEMY_HOME") == 700 ]] || act "set $ACADEMY_HOME to mode 700" chmod 700 "$ACADEMY_HOME"
  local d
  for d in "$ACADEMY_HOME/.ssh" "$APP_DIR"; do
    if [[ ! -d $d ]]; then
      act "create $d (mode 700, owned by $ACADEMY_USER)" as_academy mkdir -m 700 -- "$d"
    elif [[ $(stat -c %a "$d") != 700 ]]; then
      act "set $d to mode 700" as_academy chmod 700 -- "$d"
    fi
  done
}

# ---------------------------------------------------------------------------------------------
# Step 3: rootless Docker prerequisites
# ---------------------------------------------------------------------------------------------
apt_install() {
  # needrestart (Ubuntu's default) would otherwise restart neighbour services after the install:
  # NEEDRESTART_MODE=l only lists what it would restart, NEEDRESTART_SUSPEND=1 turns its apt hook off.
  DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l NEEDRESTART_SUSPEND=1 "$APT_GET" install -y -q --no-install-recommends \
    -o DPkg::Lock::Timeout=120 "${PKG_INSTALL[@]}" </dev/null
}

next_subid_start() {
  # First start above every range in /etc/subuid and /etc/subgid (at least 100000).
  awk -F: 'BEGIN { m = 100000 } NF >= 3 && $2 ~ /^[0-9]+$/ && $3 ~ /^[0-9]+$/ { e = $2 + $3; if (e > m) m = e }
    END { print m }' /etc/subuid /etc/subgid 2>/dev/null
}

step_rootless() {
  log "step 3/7: rootless Docker prerequisites"
  if ((${#PKG_INSTALL[@]})); then
    act "install ${PKG_INSTALL[*]} (new packages only; nothing upgraded or removed; needrestart will not restart services)" apt_install
  fi
  if [[ -r /proc/sys/kernel/apparmor_restrict_unprivileged_userns ]] &&
    [[ $(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns) == 1 ]] &&
    ! grep -rqs -- '/usr/bin/rootlesskit' /etc/apparmor.d/; then
    warn "unprivileged user namespaces are restricted by AppArmor and no profile for /usr/bin/rootlesskit was" \
      "found in /etc/apparmor.d; rootless Docker may fail to start (Ubuntu's apparmor package normally ships one)"
  fi

  if ! user_exists; then
    log "[dry-run] would: add subuid/subgid ranges if missing, write the delegation drop-in, enable linger"
    return 0
  fi
  local uid start
  uid="$(id -u "$ACADEMY_USER")"
  if grep -qE "^($ACADEMY_USER|$uid):" /etc/subuid 2>/dev/null && grep -qE "^($ACADEMY_USER|$uid):" /etc/subgid 2>/dev/null; then
    log "subuid/subgid ranges for $ACADEMY_USER exist"
  else
    start="$(next_subid_start)"
    act "add subuid/subgid range $start-$((start + 65535)) for $ACADEMY_USER" \
      usermod --add-subuids "$start-$((start + 65535))" --add-subgids "$start-$((start + 65535))" "$ACADEMY_USER"
  fi

  local dropdir="/etc/systemd/system/user@$uid.service.d" created=0
  if cmp -s <(delegate_conf) "$dropdir/delegate.conf" 2>/dev/null; then
    log "cgroup delegation drop-in exists"
  else
    act "write $dropdir/delegate.conf (Delegate=cpu cpuset io memory pids, this user only)" write_delegate "$dropdir"
    created=1
  fi
  if [[ $TEST_MODE == 1 ]]; then
    log "systemctl daemon-reload, loginctl enable-linger and the delegation check: skipped (test mode)"
    return 0
  fi
  if ((DRY_RUN)); then
    log "[dry-run] would: systemctl daemon-reload (if the drop-in is new), loginctl enable-linger $ACADEMY_USER," \
      "and check that memory and pids are delegated"
    return 0
  fi
  local was_active
  was_active="$(systemctl is-active "user@$uid.service" 2>/dev/null || true)"
  ((created == 0)) || act "reload systemd unit files (systemctl daemon-reload)" systemctl daemon-reload
  if [[ -e /var/lib/systemd/linger/$ACADEMY_USER ]]; then
    log "linger is enabled for $ACADEMY_USER"
  else
    act "enable linger for $ACADEMY_USER (its user services run without a login)" loginctl enable-linger "$ACADEMY_USER"
  fi
  if ! delegation_ok "$uid" && ((created)) && [[ $was_active == active ]]; then
    act "restart user@$uid.service (academy's own systemd instance only) so the delegation applies" \
      systemctl restart "user@$uid.service"
  fi
  if delegation_ok "$uid"; then
    log "cgroup delegation verified: $(cat "$(controllers_file "$uid")")"
  else
    warn "memory/pids are NOT delegated to $ACADEMY_USER's systemd ($(controllers_file "$uid")); container" \
      "memory and pids limits will be ignored by rootless Docker. Check after a reboot or ask."
  fi
}

write_delegate() {
  install -d -o root -g root -m 755 -- "$1"
  delegate_conf >"$1/delegate.conf"
  chmod 644 -- "$1/delegate.conf"
}

controllers_file() { printf '/sys/fs/cgroup/user.slice/user-%s.slice/user@%s.service/cgroup.controllers' "$1" "$1"; }

delegation_ok() {
  local f i
  f="$(controllers_file "$1")"
  for i in $(seq 1 15); do
    if [[ -r $f ]] && grep -qw memory "$f" && grep -qw pids "$f"; then return 0; fi
    sleep 1
  done
  return 1
}

# ---------------------------------------------------------------------------------------------
# Step 4: forced-command dispatcher and deploy key
# ---------------------------------------------------------------------------------------------
step_dispatcher_and_key() {
  log "step 4/7: forced-command dispatcher and deploy key"
  if [[ ! -d $ENTRY_DIR ]]; then
    act "create $ENTRY_DIR (root-owned, mode 755)" install -d -o root -g root -m 755 -- "$ENTRY_DIR"
  fi
  if same_as_block entry "$ENTRY" && [[ $(stat -c '%a %U %G' "$ENTRY") == "755 root root" ]]; then
    log "$ENTRY is up to date"
  else
    act "install $ENTRY (root-owned, mode 755, not writable by $ACADEMY_USER)" write_block entry "$ENTRY" 755
  fi

  local sshdir="$ACADEMY_HOME/.ssh"
  local ak="$sshdir/authorized_keys" have=0 current=""
  # authorized_keys belongs to academy: root never opens it. It is read and replaced as academy,
  # so a symlink planted there can only ever reach what academy itself may read or write.
  [[ ! -L $sshdir && ! -L $ak ]] || die "$sshdir or $ak is a symlink; refusing to touch it"
  if as_academy test -e "$ak"; then
    current="$(as_academy cat -- "$ak")" || die "cannot read $ak as $ACADEMY_USER"
    have="$(grep -cE " ${KEY_COMMENT}\$" <<<"$current" || true)"
  fi
  if ((have > 0 && ROTATE_KEY == 0)); then
    log "a deploy key (comment $KEY_COMMENT) is already in $ak; not generating or printing a new one" \
      "(run with --rotate-key to replace it)"
    return 0
  fi
  if ((ROTATE_KEY)); then
    local others
    others="$(grep -vE " ${KEY_COMMENT}\$" <<<"$current" | grep -vE '^[[:space:]]*(#|$)' || true)"
    if [[ -n $others ]]; then
      warn "$ak holds key lines this script did not add (they are kept). Check that you know every one:"
      # These lines are academy-controlled: print only printable characters, one indented line each.
      LC_ALL=C tr -cd '[:print:]\n' <<<"$others" | cut -c1-160 | sed 's/^/    /' >&2
    fi
    warn "if the old deploy key may have been stolen, rotating it is NOT enough: whoever used it could have" \
      "changed files academy owns (~/.ssh/authorized_keys, ~/.profile, ~/app scripts). Inspect them, or" \
      "delete the academy user and its home and re-run this bootstrap."
  fi
  if ((DRY_RUN)); then
    log "[dry-run] would: generate an ed25519 deploy key, add it to $ak as" \
      "command=\"$ENTRY\",restrict ... $KEY_COMMENT$( ((have)) && printf ' (replacing the old line)'), print the private half once"
    return 0
  fi
  KEY_FILE="$WORK_DIR/academy_deploy"
  ssh-keygen -q -t ed25519 -N '' -C "$KEY_COMMENT" -f "$KEY_FILE" </dev/null >/dev/null
  local line
  line="command=\"$ENTRY\",restrict $(cat -- "$KEY_FILE.pub")"
  # New content is built in root's private work dir, then written by academy to a fresh temp file
  # in ~/.ssh (mktemp: O_EXCL, never follows a symlink) and renamed over authorized_keys.
  {
    if [[ -n $current ]]; then grep -vE " ${KEY_COMMENT}\$" <<<"$current" || true; fi
    printf '%s\n' "$line"
  } >"$WORK_DIR/authorized_keys.new"
  [[ ! -L $sshdir && ! -L $ak ]] || die "$sshdir or $ak became a symlink; refusing to touch it"
  local tmp
  tmp="$(as_academy mktemp "$sshdir/.authorized_keys.XXXXXXXX")" || die "cannot create a temp file in $sshdir"
  if ! { as_academy tee -- "$tmp" <"$WORK_DIR/authorized_keys.new" >/dev/null &&
    as_academy chmod 600 -- "$tmp" && as_academy mv -f -T -- "$tmp" "$ak"; }; then
    as_academy rm -f -- "$tmp"
    die "could not write $ak"
  fi
  KEY_INSTALLED=1
  if ((have > 0)); then
    log "replaced the old $KEY_COMMENT key in $ak (other keys kept)"
    done_note "rotated the deploy key in $ak"
  else
    log "added the deploy key to $ak (forced command, restrict)"
    done_note "added the deploy key to $ak"
  fi
}

# ---------------------------------------------------------------------------------------------
# Steps 5-7: nginx and the certificate
# ---------------------------------------------------------------------------------------------
cert_present() { [[ -f $CERT_DIR/fullchain.pem && -f $CERT_DIR/privkey.pem ]]; }

nginx_complete() {
  same_as_block vhost-full "$SITE_AVAIL" && [[ -L $SITE_ENABLED ]] &&
    same_as_block cf-realip "$SNIP_REALIP" && same_as_block origin-lock "$SNIP_LOCK" && cert_present
}

# nginx -t, then the default-server check for each port given, then a graceful reload.
nginx_apply() {
  local out p
  if ! out="$(nginx -t 2>&1)"; then
    local hint=""
    if [[ " $* " == *" 443 "* ]] && cert_present; then
      hint=$'\n'"If the certificate in $CERT_DIR is unusable, delete ONLY this name's lineage with"
      hint+=$'\n'"  $CERTBOT_BIN delete --cert-name $DOMAIN"$'\n'"and re-run this script (other certificates are untouched)."
    fi
    die "nginx -t failed with the academy files in place:"$'\n'"$out$hint"
  fi
  for p in "$@"; do
    if our_block_is_default "$p"; then
      die "with our vhost loaded, it would be the implicit default server on port $p (a neighbour listens there" \
        "and none is default_server). The owner can mark one existing site default_server, then re-run."
    fi
  done
  nginx -s reload || die "nginx -s reload failed"
  NGINX_RELOADED=1
  log "nginx -t passed; nginx reloaded gracefully"
}

step_nginx_http() {
  log "step 5/7: nginx HTTP-only vhost (ACME challenge)"
  if nginx_complete; then
    log "full vhost, snippets and certificate are already in place; steps 5-7 have nothing to do"
    return 0
  fi
  if same_as_block vhost-full "$SITE_AVAIL" || same_as_block vhost-http "$SITE_AVAIL"; then
    if [[ -L $SITE_ENABLED && -d $WEBROOT ]]; then
      log "$SITE_AVAIL is installed (left by an earlier, unfinished run)"
      ((DRY_RUN)) || nginx_apply 80 # a run interrupted before its reload may have left it unloaded
      return 0
    fi
  fi
  if ((DRY_RUN)); then
    log "[dry-run] would: create $WEBROOT, install $SITE_AVAIL (HTTP-only) and link $SITE_ENABLED," \
      "run nginx -t and the default-server check, then nginx -s reload"
    return 0
  fi
  ROLLBACK_ARMED=1
  if [[ ! -d $WEBROOT ]]; then
    track "$WEBROOT"
    act "create $WEBROOT" install -d -o root -g root -m 755 -- "$WEBROOT"
  fi
  if [[ ! -e $SITE_AVAIL ]]; then
    track "$SITE_AVAIL"
    act "install $SITE_AVAIL (HTTP-only vhost)" write_block vhost-http "$SITE_AVAIL" 644
  fi
  if [[ ! -L $SITE_ENABLED ]]; then
    track "$SITE_ENABLED"
    act "link $SITE_ENABLED -> $SITE_AVAIL" ln -s -- "$SITE_AVAIL" "$SITE_ENABLED"
  fi
  nginx_apply 80
}

step_cert() {
  log "step 6/7: TLS certificate for $DOMAIN"
  if cert_present; then
    log "certificate exists in $CERT_DIR (certbot renews it on its own timer)"
    return 0
  fi
  local email_args=(--register-unsafely-without-email)
  [[ -z ${ACADEMY_CERT_EMAIL:-} ]] || email_args=(--email "$ACADEMY_CERT_EMAIL")
  act "request the certificate with certbot (webroot $WEBROOT, this name only)" \
    "$CERTBOT_BIN" certonly --webroot -w "$WEBROOT" -d "$DOMAIN" --cert-name "$DOMAIN" \
    --non-interactive --agree-tos --keep-until-expiring "${email_args[@]}" \
    --deploy-hook "systemctl reload nginx" </dev/null ||
    die "certbot could not get a certificate for $DOMAIN (check DNS and that port 80 reaches this server)"
  ((DRY_RUN)) || cert_present || die "certbot finished but $CERT_DIR has no fullchain.pem/privkey.pem"
}

step_nginx_full() {
  log "step 7/7: full vhost (HTTPS, real client IP, origin lock)"
  if nginx_complete; then
    log "full vhost is installed"
    return 0
  fi
  if ((DRY_RUN)); then
    log "[dry-run] would: install $SNIP_REALIP and $SNIP_LOCK, replace $SITE_AVAIL with the full vhost," \
      "run nginx -t and the default-server check, then nginx -s reload"
    return 0
  fi
  ROLLBACK_ARMED=1
  if [[ ! -e $SNIP_REALIP ]]; then
    track "$SNIP_REALIP"
    act "install $SNIP_REALIP" write_block cf-realip "$SNIP_REALIP" 644
  fi
  if [[ ! -e $SNIP_LOCK ]]; then
    track "$SNIP_LOCK"
    act "install $SNIP_LOCK" write_block origin-lock "$SNIP_LOCK" 644
  fi
  if ! same_as_block vhost-full "$SITE_AVAIL"; then
    track "$SITE_AVAIL"
    act "install the full vhost as $SITE_AVAIL" write_block vhost-full "$SITE_AVAIL" 644
  fi
  if [[ ! -L $SITE_ENABLED ]]; then
    track "$SITE_ENABLED"
    act "link $SITE_ENABLED -> $SITE_AVAIL" ln -s -- "$SITE_AVAIL" "$SITE_ENABLED"
  fi
  nginx_apply 80 443
}

# ---------------------------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------------------------
summary() {
  local n
  printf '\n============================== academy bootstrap: summary ==============================\n'
  if ((DRY_RUN)); then
    printf 'DRY RUN: nothing was changed.\n'
  elif ((${#SUMMARY[@]})); then
    printf 'Changed in this run:\n'
    for n in "${SUMMARY[@]}"; do printf '  - %s\n' "$n"; done
  else
    printf 'Nothing to change: everything was already in place.\n'
  fi
  if [[ -r $HOST_KEY_PUB ]]; then
    local kt kb
    read -r kt kb _ <"$HOST_KEY_PUB"
    printf '\nGitHub secret SSH_KNOWN_HOSTS (one line, copy it exactly):\n%s %s %s\n' "$SSH_HOST" "$kt" "$kb"
  fi
  printf 'GitHub secret SSH_HOST: %s\n' "$SSH_HOST"
  if ((KEY_INSTALLED)); then
    print_private_key
  elif ((DRY_RUN == 0)); then
    printf '\nThe deploy key was not changed in this run, so no private key is printed.\n'
  fi
  printf '\nNext steps for the owner (see docs/deploy-guide-bn.md):\n'
  printf '  1. Put SSH_PRIVATE_KEY, SSH_KNOWN_HOSTS and SSH_HOST into the GitHub environment "production".\n'
  printf '  2. Run the "ops" workflow with action "provision" (installs rootless Docker for academy, writes .env).\n'
  printf '  3. Merge to main and watch the "deploy" workflow.\n'
  printf '  Keep the Cloudflare proxy ON for academy: the origin only accepts Cloudflare on HTTPS.\n'
  printf '=========================================================================================\n'
}

usage() {
  printf 'usage: bash bootstrap-root.sh [--dry-run] [--rotate-key] [--host <host-or-ip>]\n'
}

parse_args() {
  while (($#)); do
    case "$1" in
      --dry-run) DRY_RUN=1 ;;
      --rotate-key) ROTATE_KEY=1 ;;
      --host)
        (($# >= 2)) || {
          usage >&2
          exit 64
        }
        SSH_HOST="$2"
        shift
        ;;
      -h | --help)
        usage
        exit 0
        ;;
      *)
        usage >&2
        exit 64
        ;;
    esac
    shift
  done
  [[ $SSH_HOST =~ ^[A-Za-z0-9.:-]{1,253}$ ]] || die "invalid --host value"
}

main() {
  parse_args "$@"
  [[ $(id -u) -eq 0 ]] || die "run this as root"
  cd /
  trap on_exit EXIT
  trap 'exit 130' INT TERM HUP
  log "academy bootstrap for $DOMAIN$( ((DRY_RUN)) && printf ' (DRY RUN: nothing will be changed)')"
  preflight
  if ((DRY_RUN == 0)); then
    WORK_DIR="$(mktemp -d /tmp/academy-bootstrap.XXXXXXXX)"
  fi
  step_user
  step_rootless
  step_dispatcher_and_key
  step_nginx_http
  step_cert
  step_nginx_full
  ROLLBACK_ARMED=0
  summary
}

main "$@" </dev/null
