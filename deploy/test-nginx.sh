#!/usr/bin/env bash
# Tests the academy nginx vhost templates in throwaway nginx containers on a private Docker
# network. The production files under deploy/nginx/ are mounted unmodified at the paths the
# server uses; where a scenario needs more trusted addresses (a stand-in for Cloudflare) or the
# origin lock disabled, it mounts a small override file at the snippet path that `include`s the
# real file and adds one line. A stub upstream runs inside the nginx container's network
# namespace on 127.0.0.1:3100, so the production proxy_pass line is exercised as written, and
# echoes the forwarding headers it received.
# A stub neighbour site (no default_server, like the existing sites on the host may be) is
# loaded in the same nginx in every scenario, with our vhost under its install name
# zz-academy.suhanurrahman.com so it loads after the neighbour; the neighbour must stay the
# implicit default server for unknown hosts, bare-IP and no-SNI requests on 80 and 443.
# Prints OK and exits 0 only if every check holds. Cleans up every container, network and
# temporary file it creates.
# shellcheck disable=SC2016  # single quotes are intentional: literal nginx $variables
set -euo pipefail

cd "$(dirname "$0")/.."

NGINX_IMAGE="${NGINX_IMAGE:-nginx:stable}"
NGINX_DIR="deploy/nginx"
HTTP_VHOST="$NGINX_DIR/academy.suhanurrahman.com.http.conf"
FULL_VHOST="$NGINX_DIR/academy.suhanurrahman.com.conf"
REALIP="$NGINX_DIR/cloudflare-realip.conf"
LOCK="$NGINX_DIR/academy-origin-lock.conf"
DOMAIN="academy.suhanurrahman.com"
SNIPPETS="/etc/nginx/snippets"
# File name the bootstrap installs our vhost under in sites-available/sites-enabled. Overridable
# only to mutation-test the coexistence check (e.g. ACADEMY_VHOST_NAME=academy.suhanurrahman.com
# loads ours first and must make this test fail).
ACADEMY_VHOST_NAME="${ACADEMY_VHOST_NAME:-zz-academy.suhanurrahman.com}"
NEIGHBOUR="neighbour.test"

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}
step() { printf '== %s\n' "$*"; }

command -v docker >/dev/null || fail "docker is not installed"
command -v openssl >/dev/null || fail "openssl is not installed"
for f in "$HTTP_VHOST" "$FULL_VHOST" "$REALIP" "$LOCK"; do
  [ -f "$f" ] || fail "$f is missing"
done

# ---------------------------------------------------------------------------------------------
# Static checks
# ---------------------------------------------------------------------------------------------
step "static checks"

# Every shared-memory zone and every http-level variable we declare must be academy_-prefixed,
# because these names are global across all server blocks on the host.
names="$(cat "$HTTP_VHOST" "$FULL_VHOST" "$REALIP" "$LOCK" |
  sed -e 's/#.*//' |
  grep -oE '(zone=[A-Za-z0-9_]+|shared:[A-Za-z0-9_]+|^[[:space:]]*(geo|map)[[:space:]].*\{)' || true)"
zone_names="$(grep -oE '(zone=|shared:)[A-Za-z0-9_]+' <<<"$names" | sed -E 's/^(zone=|shared:)//' || true)"
var_names="$(grep -E '^[[:space:]]*(geo|map)[[:space:]]' <<<"$names" |
  grep -oE '\$[A-Za-z0-9_]+[[:space:]]*\{' | tr -d '${ \t' || true)"
[ -n "$zone_names" ] || fail "no limit_req/ssl zones found"
[ "$(grep -c . <<<"$zone_names")" -ge 2 ] || fail "expected at least two limit_req zones"
while read -r z; do
  [[ "$z" == academy_* ]] || fail "zone name '$z' is not academy_-prefixed"
done <<<"$zone_names"
[ -n "$var_names" ] || fail "no geo/map variables found"
while read -r v; do
  [[ "$v" == academy_* ]] || fail "geo/map variable '\$$v' is not academy_-prefixed"
done <<<"$var_names"
grep -Eq '^[[:space:]]*limit_req_zone[[:space:]]+\$binary_remote_addr[[:space:]]' "$FULL_VHOST" ||
  fail "general limit_req_zone must be keyed on \$binary_remote_addr"
grep -Eq '^[[:space:]]*limit_req_status[[:space:]]+429;' "$FULL_VHOST" || fail "limit_req_status 429 missing"

# The real-IP snippet must be included only inside server blocks (depth >= 1), never at http
# level, so it cannot change client addresses for the neighbours' sites.
awk -v snip="$SNIPPETS/academy-cloudflare-realip.conf" '
  { line = $0; sub(/#.*/, "", line) }
  line ~ "include[[:space:]]+" snip { if (depth < 1) bad = 1; found = 1 }
  { n = gsub(/\{/, "{", line); m = gsub(/\}/, "}", line); depth += n - m }
  END { exit (found && !bad) ? 0 : 1 }
' "$FULL_VHOST" || fail "real-IP snippet must be included inside server blocks only"
grep -Eq "include[[:space:]]+$SNIPPETS/academy-origin-lock.conf;" "$FULL_VHOST" ||
  fail "full vhost must include $SNIPPETS/academy-origin-lock.conf"
if grep -Eq 'set_real_ip_from|real_ip_header' <<<"$(sed -e 's/#.*//' "$FULL_VHOST" "$HTTP_VHOST")"; then
  fail "real-IP directives belong only in the snippet"
fi

# The two Cloudflare range lists must be identical and cover IPv4 and IPv6.
realip_ranges="$(sed -e 's/#.*//' "$REALIP" | awk '$1 == "set_real_ip_from" { sub(/;$/, "", $2); print $2 }' | sort)"
lock_ranges="$(sed -e 's/#.*//' "$LOCK" | awk 'NF { if ($2 != "1;") exit 1; print $1 }' | sort)" ||
  fail "every line of the origin-lock file must be '<cidr> 1;'"
[ -n "$realip_ranges" ] || fail "no set_real_ip_from ranges"
[ "$realip_ranges" = "$lock_ranges" ] || fail "real-IP and origin-lock range lists differ"
grep -q ':' <<<"$realip_ranges" || fail "no IPv6 ranges"
grep -q '\.' <<<"$realip_ranges" || fail "no IPv4 ranges"
[ "$(sed -e 's/#.*//' "$REALIP" | grep -cE '^[[:space:]]*real_ip_header[[:space:]]+CF-Connecting-IP;')" = 1 ] ||
  fail "real_ip_header CF-Connecting-IP; missing"
grep -q 'https://www.cloudflare.com/ips-v4' "$REALIP" || fail "real-IP header comment must name the source"

# ---------------------------------------------------------------------------------------------
# Docker fixtures
# ---------------------------------------------------------------------------------------------
TAG="academy-nginx-test-$$-$RANDOM"
NET="$TAG-net"
WORK="$(mktemp -d)"
CONTAINERS=()
cleanup() {
  local c
  for c in "${CONTAINERS[@]}"; do docker rm -f "$c" >/dev/null 2>&1 || true; done
  docker network rm "$NET" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

REPO="$(pwd)"
docker image inspect "$NGINX_IMAGE" >/dev/null 2>&1 || docker pull -q "$NGINX_IMAGE" >/dev/null ||
  fail "cannot pull $NGINX_IMAGE"
docker network create "$NET" >/dev/null

mkdir -p "$WORK/cert" "$WORK/webroot/.well-known/acme-challenge" "$WORK/override"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=$DOMAIN" \
  -keyout "$WORK/cert/privkey.pem" -out "$WORK/cert/fullchain.pem" >/dev/null 2>&1 ||
  fail "openssl could not create the throwaway certificate"
mkdir -p "$WORK/neighbour"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=$NEIGHBOUR" \
  -keyout "$WORK/neighbour/privkey.pem" -out "$WORK/neighbour/fullchain.pem" >/dev/null 2>&1 ||
  fail "openssl could not create the neighbour certificate"
# A neighbour site as it may exist on the host: no default_server on 80 or 443.
cat >"$WORK/neighbour/site.conf" <<EOF
server {
    listen 80;
    listen 443 ssl;
    server_name $NEIGHBOUR;
    ssl_certificate     /etc/neighbour/fullchain.pem;
    ssl_certificate_key /etc/neighbour/privkey.pem;
    location / {
        return 200 "neighbour-site host=[\$host]\n";
    }
}
EOF
: >"$WORK/empty.conf"
echo "challenge-token-$TAG" >"$WORK/webroot/.well-known/acme-challenge/test-token"
cat >"$WORK/stub.conf" <<'EOF'
pid /tmp/stub.pid;
events {}
http {
  access_log off;
  server {
    listen 127.0.0.1:3100;
    location / {
      add_header X-Powered-By stub always;
      return 200 "xff=[$http_x_forwarded_for] cfip=[$http_cf_connecting_ip] proto=[$http_x_forwarded_proto] host=[$http_host]\n";
    }
  }
}
EOF
chmod -R a+rX "$WORK"

# Two long-lived client containers with distinct addresses on the private network.
start_client() {
  local name="$TAG-$1"
  docker run -d --name "$name" --network "$NET" --entrypoint sleep "$NGINX_IMAGE" infinity >/dev/null
  CONTAINERS+=("$name")
}
ip_of() { docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$1"; }
start_client trusted
start_client untrusted
CLIENT_A="$TAG-trusted"
CLIENT_B="$TAG-untrusted"
IP_A="$(ip_of "$CLIENT_A")"
IP_B="$(ip_of "$CLIENT_B")"
[ -n "$IP_A" ] && [ -n "$IP_B" ] && [ "$IP_A" != "$IP_B" ] || fail "clients have no distinct addresses"

# Override files. Each includes the REAL production file (mounted under /opt/academy-real) and
# adds a single line, so the production content itself is what gets tested.
printf 'include /opt/academy-real/cloudflare-realip.conf;\nset_real_ip_from %s/32;\n' "$IP_A" \
  >"$WORK/override/realip-trust-a.conf"
printf 'include /opt/academy-real/academy-origin-lock.conf;\n%s/32 1;\n' "$IP_A" \
  >"$WORK/override/lock-trust-a.conf"
printf '0.0.0.0/0 1;\n::/0 1;\n' >"$WORK/override/lock-disabled.conf"
chmod a+r "$WORK"/override/*

NGINX=""
NGINX_IP=""
# start_nginx <vhost> <realip snippet source> <origin-lock snippet source>
start_nginx() {
  stop_nginx
  NGINX="$TAG-nginx-$RANDOM"
  # conf.d/*.conf loads alphabetically like sites-enabled/*: the image's default.conf is masked,
  # the neighbour loads first, ours (zz-...) after it.
  docker run -d --name "$NGINX" --network "$NET" -e NGINX_ENTRYPOINT_QUIET_LOGS=1 \
    -v "$WORK/empty.conf:/etc/nginx/conf.d/default.conf:ro" \
    -v "$WORK/neighbour/site.conf:/etc/nginx/conf.d/$NEIGHBOUR.conf:ro" \
    -v "$WORK/neighbour:/etc/neighbour:ro" \
    -v "$REPO/$1:/etc/nginx/conf.d/$ACADEMY_VHOST_NAME.conf:ro" \
    -v "$2:$SNIPPETS/academy-cloudflare-realip.conf:ro" \
    -v "$3:$SNIPPETS/academy-origin-lock.conf:ro" \
    -v "$REPO/$REALIP:/opt/academy-real/cloudflare-realip.conf:ro" \
    -v "$REPO/$LOCK:/opt/academy-real/academy-origin-lock.conf:ro" \
    -v "$WORK/cert:/etc/letsencrypt/live/$DOMAIN:ro" \
    -v "$WORK/webroot:/var/www/certbot-academy:ro" \
    "$NGINX_IMAGE" >/dev/null
  CONTAINERS+=("$NGINX")
  docker run -d --name "$NGINX-stub" --network "container:$NGINX" \
    -v "$WORK/stub.conf:/etc/nginx/nginx.conf:ro" "$NGINX_IMAGE" >/dev/null
  CONTAINERS+=("$NGINX-stub")
  NGINX_IP="$(ip_of "$NGINX")"
  local i
  for i in $(seq 1 50); do
    if docker exec "$NGINX" curl -s -o /dev/null http://127.0.0.1:3100/ 2>/dev/null &&
      docker exec "$NGINX" curl -s -o /dev/null http://127.0.0.1:80/ 2>/dev/null; then
      return 0
    fi
    [ "$(docker inspect -f '{{.State.Running}}' "$NGINX")" = true ] || {
      docker logs "$NGINX" >&2 || true
      fail "nginx container exited"
    }
    sleep 0.2
    [ "$i" -lt 50 ] || fail "nginx or stub did not become ready"
  done
}
stop_nginx() {
  if [ -n "$NGINX" ]; then
    docker rm -f "$NGINX-stub" "$NGINX" >/dev/null 2>&1 || true
    NGINX=""
  fi
}

# curl_from <client> <curl args...>: runs curl in a client container against the nginx under
# test, resolving the domain to it on both ports. Prints curl's output; returns curl's status.
curl_from() {
  local client="$1"
  shift
  docker exec "$client" curl -sS --max-time 5 -k \
    --resolve "$DOMAIN:443:$NGINX_IP" --resolve "$DOMAIN:80:$NGINX_IP" "$@"
}
# status_of <client> <curl args...>: prints the HTTP status (000 if the connection was closed).
status_of() { curl_from "$@" -o /dev/null -w '%{http_code}' 2>/dev/null || true; }
# expect_neighbour <what> <client> <port 80|443>: requests that do not name our site must be
# answered by the neighbour (the implicit default server), never by our vhost.
expect_neighbour() {
  local what="$1" client="$2" port="$3" out scheme=http
  [ "$port" = 443 ] && scheme=https
  # Neighbour's own Host / SNI.
  out="$(docker exec "$client" curl -sS --max-time 5 -k --resolve "$NEIGHBOUR:$port:$NGINX_IP" \
    "$scheme://$NEIGHBOUR/" 2>&1)" || fail "$what: neighbour request failed on $port: $out"
  grep -Fq "neighbour-site host=[$NEIGHBOUR]" <<<"$out" || fail "$what: neighbour host on $port: $out"
  # Unknown Host / SNI.
  out="$(docker exec "$client" curl -sS --max-time 5 -k --resolve "unknown.example:$port:$NGINX_IP" \
    "$scheme://unknown.example/" 2>&1)" || fail "$what: unknown-host request not answered on $port: $out"
  grep -Fq 'neighbour-site host=[unknown.example]' <<<"$out" ||
    fail "$what: unknown host on $port not served by the neighbour default: $out"
  # Bare IP (on 443: no SNI at all).
  out="$(docker exec "$client" curl -sS --max-time 5 -k "$scheme://$NGINX_IP:$port/" 2>&1)" ||
    fail "$what: bare-IP request not answered on $port: $out"
  grep -Fq "neighbour-site host=[$NGINX_IP]" <<<"$out" ||
    fail "$what: bare-IP request on $port not served by the neighbour default: $out"
  if [ "$port" = 443 ]; then
    out="$(docker exec "$client" sh -c "openssl s_client -connect $NGINX_IP:443 -noservername </dev/null 2>/dev/null |
      openssl x509 -noout -subject" 2>&1)" || true
    grep -Fq "CN=$NEIGHBOUR" <<<"$out" || fail "$what: no-SNI handshake did not present the neighbour cert: $out"
  fi
}
expect_eq() { [ "$2" = "$3" ] || fail "$1: expected [$3], got [$2]"; }
# expect_closed <what> <client> [curl args...]: GET https://DOMAIN/ must get no HTTP response at
# all (nginx 444 closes the connection after the TLS handshake). curl reports that as 52 (empty
# reply) or 56 (TLS EOF), depending on its TLS library.
expect_closed() {
  local what="$1" client="$2" rc=0 out
  shift 2
  out="$(curl_from "$client" "$@" -o /dev/null -w 'status=%{http_code}' "https://$DOMAIN/" 2>&1)" || rc=$?
  case "$rc" in 52 | 56) ;; *) fail "$what: connection not closed (curl rc=$rc): $out" ;; esac
  grep -q 'status=000' <<<"$out" || fail "$what: got an HTTP response: $out"
}

# ---------------------------------------------------------------------------------------------
# nginx -t on both templates (with the production snippets)
# ---------------------------------------------------------------------------------------------
step "nginx -t passes for both templates"
for vhost in "$HTTP_VHOST" "$FULL_VHOST"; do
  out="$(docker run --rm \
    -v "$WORK/empty.conf:/etc/nginx/conf.d/default.conf:ro" \
    -v "$REPO/$vhost:/etc/nginx/conf.d/$ACADEMY_VHOST_NAME.conf:ro" \
    -v "$REPO/$REALIP:$SNIPPETS/academy-cloudflare-realip.conf:ro" \
    -v "$REPO/$LOCK:$SNIPPETS/academy-origin-lock.conf:ro" \
    -v "$WORK/cert:/etc/letsencrypt/live/$DOMAIN:ro" \
    "$NGINX_IMAGE" nginx -t 2>&1)" || {
    printf '%s\n' "$out" >&2
    fail "nginx -t failed for $vhost"
  }
done

# ---------------------------------------------------------------------------------------------
# HTTP-only vhost (before a certificate exists)
# ---------------------------------------------------------------------------------------------
step "http-only vhost: 404 for /, serves the ACME challenge"
start_nginx "$HTTP_VHOST" "$REPO/$REALIP" "$REPO/$LOCK"
expect_eq "http vhost GET /" "$(status_of "$CLIENT_B" "http://$DOMAIN/")" 404
expect_eq "http vhost GET /login" "$(status_of "$CLIENT_B" "http://$DOMAIN/login")" 404
body="$(curl_from "$CLIENT_B" -f "http://$DOMAIN/.well-known/acme-challenge/test-token")" ||
  fail "http vhost did not serve the challenge file"
expect_eq "challenge body" "$body" "challenge-token-$TAG"
expect_neighbour "http-only vhost coexistence" "$CLIENT_B" 80

# ---------------------------------------------------------------------------------------------
# Full vhost, origin lock disabled by override; client A trusted as a Cloudflare stand-in.
# ---------------------------------------------------------------------------------------------
step "full vhost: real client IP handling (origin lock disabled)"
start_nginx "$FULL_VHOST" "$WORK/override/realip-trust-a.conf" "$WORK/override/lock-disabled.conf"

# Untrusted peer with forged headers: upstream must see only the real peer address.
resp="$(curl_from "$CLIENT_B" -D - -H 'X-Forwarded-For: 9.9.9.9' -H 'CF-Connecting-IP: 8.8.8.8' \
  "https://$DOMAIN/")" || fail "request from untrusted peer failed"
grep -Fq "xff=[$IP_B] " <<<"$resp" || fail "untrusted peer: upstream X-Forwarded-For is not [$IP_B]: $resp"
grep -Fq 'cfip=[]' <<<"$resp" || fail "untrusted peer: CF-Connecting-IP reached the upstream: $resp"
grep -Fq 'proto=[https]' <<<"$resp" || fail "X-Forwarded-Proto is not https: $resp"
grep -Fq "host=[$DOMAIN]" <<<"$resp" || fail "Host is not $DOMAIN: $resp"
if grep -iq '^x-powered-by' <<<"$resp"; then fail "X-Powered-By is not hidden: $resp"; fi

# Trusted peer: CF-Connecting-IP becomes the only X-Forwarded-For entry.
resp="$(curl_from "$CLIENT_A" -H 'X-Forwarded-For: 9.9.9.9' -H 'CF-Connecting-IP: 8.8.8.8' \
  "https://$DOMAIN/")" || fail "request from trusted peer failed"
grep -Fq 'xff=[8.8.8.8] ' <<<"$resp" || fail "trusted peer: upstream X-Forwarded-For is not [8.8.8.8]: $resp"
resp="$(curl_from "$CLIENT_A" -H 'CF-Connecting-IP: 2001:db8::7' "https://$DOMAIN/")" ||
  fail "request from trusted peer (IPv6 client) failed"
grep -Fq 'xff=[2001:db8::7] ' <<<"$resp" || fail "trusted peer: IPv6 client address not restored: $resp"

step "full vhost: http redirects to https, challenge still served on port 80"
hdrs="$(curl_from "$CLIENT_B" -o /dev/null -D - "http://$DOMAIN/courses?x=1")" || fail "http request failed"
grep -Eq '^HTTP/[0-9.]+ 301' <<<"$hdrs" || fail "http is not a 301: $hdrs"
grep -iq "^location: https://$DOMAIN/courses?x=1"$'\r'"\?$" <<<"$hdrs" || fail "bad redirect target: $hdrs"
body="$(curl_from "$CLIENT_B" -f "http://$DOMAIN/.well-known/acme-challenge/test-token")" ||
  fail "full vhost did not serve the challenge file on port 80"
expect_eq "challenge body (full vhost)" "$body" "challenge-token-$TAG"
body="$(curl_from "$CLIENT_B" -f "https://$DOMAIN/.well-known/acme-challenge/test-token")" ||
  fail "full vhost did not serve the challenge file on 443"
expect_eq "challenge body (full vhost, 443)" "$body" "challenge-token-$TAG"

step "full vhost: rate limits (forged headers cannot change the identity)"
# GETs to an auth path are not subject to the POST limit.
for i in $(seq 1 15); do
  expect_eq "GET /login #$i" "$(status_of "$CLIENT_A" "https://$DOMAIN/login")" 200
done
limited=0
for i in $(seq 1 40); do
  code="$(status_of "$CLIENT_B" -X POST -d x=1 -H "X-Forwarded-For: 10.0.$i.1" \
    -H "CF-Connecting-IP: 10.1.$i.1" "https://$DOMAIN/login")"
  case "$code" in
    429) limited=$((limited + 1)) ;;
    200) ;;
    *) fail "POST /login #$i returned $code" ;;
  esac
done
[ "$limited" -ge 1 ] || fail "40 rapid POSTs to /login from one address produced no 429"
echo "   $limited of 40 POSTs were limited"
expect_eq "GET / after the POST burst" "$(status_of "$CLIENT_B" "https://$DOMAIN/")" 200
# The other auth paths share the same per-address budget (allow one refill since the burst).
for p in register forgot-password/ reset-password verify-email; do
  codes=""
  for i in 1 2 3; do codes+="$(status_of "$CLIENT_B" -X POST -d x=1 "https://$DOMAIN/$p?next=%2F") "; done
  grep -q 429 <<<"$codes" || fail "POST /$p is not rate-limited after the burst: $codes"
done
expect_eq "POST /login from a different address" \
  "$(status_of "$CLIENT_A" -X POST -d x=1 "https://$DOMAIN/login")" 200

# ---------------------------------------------------------------------------------------------
# Origin lock with the unmodified production files: neither test peer is Cloudflare.
# ---------------------------------------------------------------------------------------------
step "origin lock (production ranges only): non-Cloudflare peers get 444 on 443"
start_nginx "$FULL_VHOST" "$REPO/$REALIP" "$REPO/$LOCK"
for c in "$CLIENT_A" "$CLIENT_B"; do
  expect_closed "origin lock, production ranges, $c" "$c" -H 'CF-Connecting-IP: 173.245.48.1'
done
expect_eq "port 80 is not locked (redirect)" "$(status_of "$CLIENT_B" "http://$DOMAIN/")" 301

step "coexistence: the neighbour stays the default server on 80 and 443 (lock on)"
expect_neighbour "full vhost coexistence" "$CLIENT_B" 80
expect_neighbour "full vhost coexistence" "$CLIENT_B" 443

step "origin lock with client A added to the trusted overrides: A passes, B still 444"
# A plays Cloudflare (trusted by both snippets, as the real edge is). The lock must judge the
# TCP peer, not the restored client address, so a non-Cloudflare CF-Connecting-IP still passes.
start_nginx "$FULL_VHOST" "$WORK/override/realip-trust-a.conf" "$WORK/override/lock-trust-a.conf"
expect_eq "trusted peer through the lock" "$(status_of "$CLIENT_A" "https://$DOMAIN/")" 200
resp="$(curl_from "$CLIENT_A" -H 'CF-Connecting-IP: 8.8.8.8' "https://$DOMAIN/")" ||
  fail "trusted peer with CF-Connecting-IP was refused by the origin lock"
grep -Fq 'xff=[8.8.8.8] ' <<<"$resp" || fail "lock on: upstream X-Forwarded-For is not [8.8.8.8]: $resp"
expect_closed "origin lock, untrusted peer" "$CLIENT_B"
expect_closed "origin lock, untrusted peer claiming a trusted address" "$CLIENT_B" \
  -H "CF-Connecting-IP: $IP_A" -H "X-Forwarded-For: $IP_A"

stop_nginx
echo OK
