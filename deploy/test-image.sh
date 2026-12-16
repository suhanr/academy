#!/usr/bin/env bash
# Builds the production image (targets `runner` and `tools`) and checks it end to end against a
# scratch postgres:16 on a private Docker network. Prints OK and exits 0 only if every check holds.
# Everything it creates is removed on exit, also on failure.
#
# Optional: BUILD_CA_CERT=/path/to/ca.pem passes an extra CA to `npm ci` inside the build (as a
# BuildKit secret, never stored in the image) for sandboxes behind a TLS-intercepting proxy.
set -euo pipefail

cd "$(dirname "$0")/.."

ID="academy-imgtest-$$"
RUNNER_IMAGE="$ID:runner"
TOOLS_IMAGE="$ID:tools"
NET="$ID-net"
DB="$ID-db"
APP="$ID-app"
ENV_FILE="deploy/ci.env"
# Marker contained in every build-time dummy value in the Dockerfile; it must never reach the image.
BUILD_MARKER="build-time-dummy"

log() { printf '== %s\n' "$*"; }
fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}

cleanup() {
  local status=$?
  if [ "$status" -ne 0 ] && docker container inspect "$APP" >/dev/null 2>&1; then
    printf -- '--- app container logs ---\n' >&2
    docker logs "$APP" >&2 2>&1 || true
  fi
  docker rm -f "$APP" "$DB" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
  docker image rm "$RUNNER_IMAGE" "$TOOLS_IMAGE" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

command -v docker >/dev/null || fail "docker is not installed"
command -v curl >/dev/null || fail "curl is not installed"
[ -f Dockerfile ] || fail "Dockerfile is missing"

build_args=()
if [ -n "${BUILD_CA_CERT:-}" ]; then
  build_args+=(--secret "id=build_ca,src=$BUILD_CA_CERT")
fi

log "building runner and tools targets"
DOCKER_BUILDKIT=1 docker build "${build_args[@]}" --target runner -t "$RUNNER_IMAGE" .
DOCKER_BUILDKIT=1 docker build "${build_args[@]}" --target tools -t "$TOOLS_IMAGE" .

log "starting scratch postgres"
docker network create "$NET" >/dev/null
docker run -d --name "$DB" --network "$NET" --network-alias db \
  -e POSTGRES_USER=academy -e POSTGRES_PASSWORD=scratch-only -e POSTGRES_DB=academy \
  postgres:16 >/dev/null
# pg_isready over TCP: the image's first-boot init server listens on the socket only.
for _ in $(seq 1 60); do
  docker exec "$DB" pg_isready -h 127.0.0.1 -U academy -d academy >/dev/null 2>&1 && break
  sleep 1
done
docker exec "$DB" pg_isready -h 127.0.0.1 -U academy -d academy >/dev/null || fail "postgres did not start"

psql_db() { docker exec -i "$DB" psql -v ON_ERROR_STOP=1 -U academy -d academy -tA "$@"; }
tools() { docker run --rm --network "$NET" --env-file "$ENV_FILE" "$@"; }

log "migrate deploy (first run)"
tools "$TOOLS_IMAGE" npx prisma migrate deploy

log "seeding one published course"
psql_db -c "INSERT INTO \"Course\" (id, slug, title, summary, description, \"priceBdt\", status, \"updatedAt\")
  VALUES ('imgtest-course', 'image-test-course', 'Image Test Course', 'Summary', 'Description', 0, 'PUBLISHED', now());" >/dev/null

log "starting runner with production hardening (read-only, no capabilities)"
docker run -d --name "$APP" --network "$NET" --env-file "$ENV_FILE" \
  --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --tmpfs /app/.next/cache:rw,noexec,nosuid,size=128m,uid=1000,gid=1000,mode=0700 \
  --cap-drop ALL --security-opt no-new-privileges:true \
  -p 127.0.0.1::3000 \
  "$RUNNER_IMAGE" >/dev/null
PORT="$(docker port "$APP" 3000/tcp | head -n1 | sed 's/.*://')"
[ -n "$PORT" ] || fail "runner port is not published"
BASE="http://127.0.0.1:$PORT"

code() { curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$BASE$1" || true; }

healthy=""
for _ in $(seq 1 60); do
  if [ "$(code /api/health)" = "200" ]; then
    healthy=1
    break
  fi
  [ "$(docker container inspect -f '{{.State.Running}}' "$APP" 2>/dev/null)" = "true" ] || fail "runner exited"
  sleep 1
done
[ -n "$healthy" ] || fail "/api/health did not return 200 within 60 s"

expect_code() {
  local got
  got="$(code "$1")"
  [ "$got" = "$2" ] || fail "GET $1 returned $got, expected $2"
  log "GET $1 -> $got"
}
expect_code /api/health 200
expect_code / 200
expect_code /courses 200
expect_code /courses/image-test-course 200
expect_code /courses/%E0%A4%A 404

grep -q "Image Test Course" <<<"$(curl -s --max-time 15 "$BASE/courses")" ||
  fail "/courses does not list the seeded course (database read from the standalone runner)"
log "/courses lists the seeded course"

log "migrate deploy (second run, must be a no-op)"
tools "$TOOLS_IMAGE" npx prisma migrate deploy

log "create-admin from the tools image"
tools -e ADMIN_PASSWORD=image-test-password "$TOOLS_IMAGE" \
  npm run --silent create-admin -- "Image Test Admin" admin@image-test.example
role="$(psql_db -c "SELECT role FROM \"User\" WHERE email = 'admin@image-test.example';")"
[ "$role" = "ADMIN" ] || fail "create-admin did not create an ADMIN user (got '$role')"
log "admin user exists"

log "checking users, secrets and build-time values"
uid="$(docker exec "$APP" id -u)"
[ "$uid" != "0" ] || fail "runner runs as root"
tools_uid="$(docker run --rm "$TOOLS_IMAGE" id -u)"
[ "$tools_uid" != "0" ] || fail "tools image runs as root"

for image in "$RUNNER_IMAGE" "$TOOLS_IMAGE"; do
  image_env="$(docker image inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$image")"
  if grep -E '^(NEXT_PUBLIC_[A-Z0-9_]*|DATABASE_URL|APP_URL|MAIL_[A-Z_]*|SMTP_URL|ALLOW_CONSOLE_MAIL|ADMIN_PASSWORD)=' <<<"$image_env"; then
    fail "$image bakes application env into its config"
  fi
  env_files="$(docker run --rm --entrypoint sh "$image" -c \
    'find / -xdev \( -path /proc -o -path /sys \) -prune -o -name ".env*" -print 2>/dev/null' || true)"
  [ -z "$env_files" ] || fail "$image contains env files: $env_files"
done

leaked="$(docker exec "$APP" grep -rlF "$BUILD_MARKER" /app 2>/dev/null || true)"
[ -z "$leaked" ] || fail "build-time dummy values leaked into the runner: $leaked"
public_env="$(docker exec "$APP" grep -rlE 'NEXT_PUBLIC_[A-Z0-9_]+' /app/.next/static 2>/dev/null || true)"
[ -z "$public_env" ] || fail "client bundles reference NEXT_PUBLIC_ variables: $public_env"

docker exec "$APP" sh -c 'touch /app/write-test' 2>/dev/null && fail "runner root filesystem is writable"
log "runner is non-root ($uid), read-only, no env files, no build-time values"

# Lesson videos: ffmpeg is installed, and the app user owns the video directory (a fresh named
# volume mounted there inherits this ownership).
docker exec "$APP" ffmpeg -version >/dev/null 2>&1 || fail "ffmpeg is missing from the runner"
docker exec "$APP" ffprobe -version >/dev/null 2>&1 || fail "ffprobe is missing from the runner"
vol_owner="$(docker exec "$APP" stat -c '%u' /data/videos)"
[ "$vol_owner" = "$uid" ] || fail "/data/videos is owned by uid $vol_owner, not the app user ($uid)"
log "ffmpeg present, /data/videos owned by the app user"

echo OK
