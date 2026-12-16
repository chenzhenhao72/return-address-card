#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
die(){ echo "$*" >&2; exit 1; }
select_mode(){
  mode=${1:-demo}
  case "$mode" in
    demo) project=return-address-demo; file=compose.yml;;
    development) project=return-address-dev; file=compose.dev.yml;;
    production) project=return-address-prod; file=compose.production.yml;;
    *) die 'Mode: demo | development | production';;
  esac
  envfile=".env.$mode"
  # Never inherit a different installation's credentials or project settings.
  unset POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD DATABASE_URL ADMIN_USERNAME ADMIN_PASSWORD PG_PASSWORD PG_ROOT_PASSWORD APP_SECRET CARD_ENCRYPTION_KEY APP_IMAGE APP_MODE APP_PORT APP_ORIGIN SOCKET_GID SOCKET_PATH APP_VERSION STATIC_DIR COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES
}
val(){ sed -n "s/^$1=//p" "$envfile"; }
dc(){ docker compose --env-file "$envfile" -p "$project" -f "$file" "$@"; }
load(){
  select_mode "$1"
  [[ -f "$envfile" && ! -L "$envfile" ]] || die "Run bash scripts/init.sh $mode first"
  [[ $(val APP_MODE) == "$mode" ]] || die "Invalid APP_MODE"
  chmod 600 "$envfile"
  db=$(val POSTGRES_DB); role=$(val POSTGRES_USER)
  [[ "$db" =~ ^[a-z][a-z0-9_]{0,47}$ && "$role" =~ ^[a-z][a-z0-9_]{0,47}$ ]] || die 'Invalid database name/role'
}
ops(){
  load "$1"
  [[ $mode != development ]] || die "Use demo or production (Compose stack)"
  key=${BACKUP_KEY_FILE:-$PWD/private/$mode.key}
  [[ -s "$key" ]] || die 'Set BACKUP_KEY_FILE to the saved absolute key path'
  mkdir -p backups
}
crypt(){
  docker run -i --rm --network none -v "$key:/key:ro" -v "$PWD/scripts/crypt.mjs:/crypt.mjs:ro" node:24.20.0-bookworm-slim node /crypt.mjs "$1"
}
