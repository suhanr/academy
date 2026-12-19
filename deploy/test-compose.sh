#!/usr/bin/env bash
# Static checks for deploy/docker-compose.yml: renders it with `docker compose config` against a
# scratch env and asserts the isolation and hardening rules. Nothing is started or pulled.
# Prints OK and exits 0 only if every check holds.
# shellcheck disable=SC2016  # single quotes are intentional: jq programs and literal ${ patterns
set -euo pipefail

cd "$(dirname "$0")/.."

COMPOSE_SRC="deploy/docker-compose.yml"
ENV_EXAMPLE="deploy/env.production.example"

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}

command -v docker >/dev/null || fail "docker is not installed"
command -v jq >/dev/null || fail "jq is not installed"
[ -f "$COMPOSE_SRC" ] || fail "$COMPOSE_SRC is missing"
[ -f "$ENV_EXAMPLE" ] || fail "$ENV_EXAMPLE is missing"

# Render from a scratch directory that holds a copy of the compose file and a scratch .env, like
# the server's app dir (the compose file reads `.env` next to itself).
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cp "$COMPOSE_SRC" "$WORK/docker-compose.yml"
cat >"$WORK/.env" <<'EOF'
POSTGRES_PASSWORD=scratch-only
DATABASE_URL=postgresql://academy:scratch-only@db:5432/academy
APP_URL=https://academy.example.test
MAIL_TRANSPORT=smtp
SMTP_URL=smtp://user:pass@mail.example.test:587
MAIL_FROM=Shikhi.AI <no-reply@example.test>
NODE_ENV=production
EOF

render() { (cd "$WORK" && env -u TOOLS_IMAGE APP_IMAGE=registry.example.test/academy:abc123 docker compose --profile tools config --no-env-resolution --format json); }

CFG="$(render)" || fail "docker compose config failed"
q() { jq -r "$1" <<<"$CFG"; }
assert() { # assert "<description>" "<jq expression that must be true>"
  [ "$(jq -r "$2" <<<"$CFG")" = "true" ] || fail "$1"
}

# Project name and volumes.
[ "$(q .name)" = "academy" ] || fail "project name is not academy"
assert "volume names must be prefixed by the project (academy_)" \
  '[.volumes // {} | to_entries[] | .value.name | startswith("academy_")] | length > 0 and all'
assert "pgdata volume is missing" '.volumes.pgdata != null'

# Services present.
for svc in app db migrate; do
  assert "service $svc is missing" ".services.$svc != null"
done

# Published ports: exactly one, 127.0.0.1:3100 -> 3000, on app; nothing else publishes.
assert "exactly one published port in the whole stack" \
  '[.services[] | (.ports // [])[]] | length == 1'
assert "app must publish exactly 127.0.0.1:3100 -> 3000/tcp" \
  '(.services.app.ports // []) | length == 1 and (.[0].host_ip == "127.0.0.1") and ((.[0].published | tostring) == "3100") and (.[0].target == 3000)'
assert "db must publish no ports" '(.services.db.ports // []) | length == 0'
assert "migrate must publish no ports" '(.services.migrate.ports // []) | length == 0'

# No host networking, privileged mode, or Docker socket mounts anywhere.
assert "no service may use network_mode host" \
  '[.services[] | (.network_mode // "") == "host"] | any | not'
assert "no service may be privileged" \
  '[.services[] | (.privileged // false)] | any | not'
assert "no service may mount the Docker socket" \
  '[.services[] | (.volumes // [])[] | (.source // "") | test("docker\\.sock")] | any | not'
assert "no service may use pid/ipc host or add NET_ADMIN/SYS_ADMIN" \
  '[.services[] | ((.pid // "") == "host") or ((.ipc // "") == "host") or ((.cap_add // []) | any(. == "SYS_ADMIN" or . == "NET_ADMIN" or . == "ALL"))] | any | not'
assert "no service may bind-mount a host path (only named volumes and tmpfs)" \
  '[.services[] | (.volumes // [])[] | select(.type == "bind")] | length == 0'

# Resource limits, restart policy, logging.
assert "app must have a memory limit of at most 1536m (ffmpeg runs inside it) and a cpu cap" \
  '.services.app.mem_limit != null and (.services.app.mem_limit | tonumber) <= 1610612736 and (.services.app.cpus != null)'
assert "app stores lesson videos on the named volume mounted at /data/videos" \
  '[.services.app.volumes // [] | .[] | select(.type == "volume" and .source == "videos" and .target == "/data/videos")] | length == 1'
assert "db must have a memory limit" '.services.db.mem_limit != null'
assert "migrate must have a memory limit" '.services.migrate.mem_limit != null'
assert "app must restart unless-stopped" '.services.app.restart == "unless-stopped"'
assert "db must restart unless-stopped" '.services.db.restart == "unless-stopped"'
assert "app and db must set pids_limit" '(.services.app.pids_limit != null) and (.services.db.pids_limit != null)'
assert "app, db and migrate must use json-file logging with max-size 10m and max-file 3" \
  '[.services.app, .services.db, .services.migrate | (.logging.driver == "json-file") and (.logging.options["max-size"] == "10m") and (.logging.options["max-file"] == "3")] | all'

# Hardening: read-only, no capabilities, no-new-privileges, non-root, writable tmpfs only where needed.
for svc in app db migrate; do
  assert "$svc must be read_only" ".services.$svc.read_only == true"
  assert "$svc must drop ALL capabilities" "(.services.$svc.cap_drop // []) | index(\"ALL\") != null"
  assert "$svc must set no-new-privileges" "(.services.$svc.security_opt // []) | index(\"no-new-privileges:true\") != null"
  assert "$svc must run as a non-root user" "(.services.$svc.user // \"\") | (. != \"\") and (. != \"0\") and (. != \"root\") and (startswith(\"0:\") | not)"
done
assert "app needs tmpfs at /tmp" '[.services.app.tmpfs // [] | .[] | select(startswith("/tmp"))] | length == 1'
assert "app needs tmpfs at /app/.next/cache" '[.services.app.tmpfs // [] | .[] | select(startswith("/app/.next/cache"))] | length == 1'
assert "migrate needs tmpfs at /tmp and HOME under it" \
  '([.services.migrate.tmpfs // [] | .[] | select(startswith("/tmp"))] | length == 1) and ((.services.migrate.environment.HOME // "") | startswith("/tmp"))'

# Images and commands.
assert "app image must come from APP_IMAGE" '.services.app.image == "registry.example.test/academy:abc123"'
assert "migrate image must default to APP_IMAGE-tools" '.services.migrate.image == "registry.example.test/academy:abc123-tools"'
assert "migrate must be in the tools profile" '(.services.migrate.profiles // []) | index("tools") != null'
assert "migrate command must be npx prisma migrate deploy" '.services.migrate.command == ["npx","prisma","migrate","deploy"]'
assert "db password must be interpolated from .env, not a literal" \
  '.services.db.environment.POSTGRES_PASSWORD == "scratch-only"'
assert "db must use postgres:16" '.services.db.image == "postgres:16"'
assert "app must read the server .env" '(.services.app.env_file // []) | length == 1'
assert "app must wait for a healthy db" '.services.app.depends_on.db.condition == "service_healthy"'
assert "migrate must wait for a healthy db" '.services.migrate.depends_on.db.condition == "service_healthy"'
assert "db must have a healthcheck" '.services.db.healthcheck.test != null'
assert "app must have a healthcheck on /api/health" '(.services.app.healthcheck.test | join(" ")) | contains("/api/health")'

# TOOLS_IMAGE overrides the default; APP_IMAGE is required.
override="$(cd "$WORK" && env APP_IMAGE=x/y:1 TOOLS_IMAGE=x/tools:9 docker compose --profile tools config --format json | jq -r .services.migrate.image)"
[ "$override" = "x/tools:9" ] || fail "TOOLS_IMAGE does not override the migrate image (got $override)"
if (cd "$WORK" && env -u APP_IMAGE -u TOOLS_IMAGE docker compose --profile tools config >/dev/null 2>&1); then
  fail "rendering without APP_IMAGE must fail"
fi

# Networks: db only on an internal network; app on it plus a non-internal egress network.
assert "db must be attached to at least one network" '(.services.db.networks // {}) | length > 0'
assert "db must be attached only to internal networks" \
  '. as $c | [$c.services.db.networks | keys[] | $c.networks[.].internal == true] | all'
assert "app must be on the db network" \
  '. as $c | [$c.services.db.networks | keys[] | . as $n | ($c.services.app.networks // {} | has($n))] | all'
assert "app must also be on a non-internal network for outbound SMTP" \
  '. as $c | [$c.services.app.networks | keys[] | ($c.networks[.].internal // false) | not] | any'
assert "migrate must be on the db network only" \
  '. as $c | [$c.services.migrate.networks | keys[] | $c.networks[.].internal == true] | all'

# The env example lists every variable the stack reads (and only those).
for var in POSTGRES_PASSWORD DATABASE_URL APP_URL MAIL_TRANSPORT SMTP_URL MAIL_FROM NODE_ENV; do
  grep -Eq "^${var}=" "$ENV_EXAMPLE" || fail "$ENV_EXAMPLE does not list $var"
done
if grep -Eq '^(APP_IMAGE|TOOLS_IMAGE)=' "$ENV_EXAMPLE"; then
  fail "$ENV_EXAMPLE must not set APP_IMAGE/TOOLS_IMAGE (they come from the caller's environment)"
fi
unknown="$(grep -oE '\$\{[A-Z_]+' "$COMPOSE_SRC" | tr -d '${' | sort -u | grep -vxE 'APP_IMAGE|TOOLS_IMAGE|POSTGRES_PASSWORD' || true)"
[ -z "$unknown" ] || fail "compose file reads variables missing from the contract: $unknown"
echo OK
