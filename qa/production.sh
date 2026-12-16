#!/usr/bin/env bash
# Ephemeral TLS rehearsal from a clean public commit. No deployment credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="rac-qa-$(openssl rand -hex 6)"
project=$COMPOSE_PROJECT_NAME
unset APP_MODE APP_IMAGE APP_ORIGIN ADMIN_USERNAME ADMIN_PASSWORD APP_SECRET CARD_ENCRYPTION_KEY PG_PASSWORD PG_ROOT_PASSWORD POSTGRES_DB POSTGRES_USER SOCKET_GID COMPOSE_FILE
work=$(mktemp -d "$PWD/.test-XXXXXXXX")
git archive HEAD | tar -xf - -C "$work"
cd "$work"
dc(){ docker compose --env-file .env.production -p "$project" -f compose.production.yml -f qa.yml "$@"; }
cleanup(){
  if [[ -s qa.yml && -s .env.production ]]; then dc down -v >/dev/null;fi
  docker volume rm "$project-socket" >/dev/null 2>&1 || :
  docker image rm "$project:local" >/dev/null 2>&1 || :
  cd ..
  [[ $work == "$PWD"/.test-???????? ]] && rm -rf -- "$work"
}
trap cleanup EXIT
proxy=nginx:1.30.4-alpine
gid=$(docker run --rm --network none "$proxy" id -g nginx)
printf '\n' | bash scripts/init.sh production --origin https://returns.example.test --gid "$gid"
export APP_IMAGE="$project:local"
mkdir tls
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=returns.example.test \
  -keyout tls/privkey.pem -out tls/fullchain.pem 2>/dev/null
sed 's/returns.example.com/returns.example.test/g' deploy/nginx/https.conf.example >site.conf
cat >qa.yml <<YML
services:
  proxy:
    image: $proxy
    ports: ["127.0.0.1::443"]
    volumes:
      - ./site.conf:/etc/nginx/conf.d/default.conf:ro
      - ./tls:/etc/letsencrypt/live/returns.example.test:ro
      - ./run:/opt/return-address-card/run:ro
YML
socket="$PWD/run"
if [[ $(uname -s) != Linux ]]; then
  # Host file sharing may reject chmod/chown for Unix sockets.
  socket="$project-socket"
  docker volume create "$socket" >/dev/null
  sed 's|./run:/opt|socket:/opt|' qa.yml >override.yml
  mv override.yml qa.yml
  cat >>qa.yml <<YML
  app:
    volumes: ["socket:/run/rac"]
volumes:
  socket:
    external: true
    name: $socket
YML
fi
docker run --rm --network none -v "$socket:/socket" postgres:16-alpine sh -ec 'chown 1000:"$1" /socket; chmod 750 /socket' sh "$gid"
dc up -d --build --wait --wait-timeout 120
dc exec -T proxy nginx -t
port=$(dc port proxy 443)
port=${port##*:}
# The transient certificate is pinned to this one loopback client.
request(){ curl --noproxy '*' --cacert tls/fullchain.pem --resolve "returns.example.test:$port:127.0.0.1" -fsS "https://returns.example.test:$port$1"; }
[[ $(request /healthz) == '{"ok":true}' ]]
request /admin | grep -q 'id="app"'
echo 'TLS -> Nginx -> Unix socket -> Fastify -> PostgreSQL OK'
