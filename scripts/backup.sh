#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
ops "${1:-production}"
stage=$(mktemp -d backups/.stage.XXXXXX)
trap 'rm -f "$stage"/{database.dump,VERSION,RESTORE,archive}; rmdir "$stage"' EXIT
dc exec -T db pg_dump -Fc --no-owner -U "$role" -d "$db" >"$stage/database.dump"
{
  echo "mode=$mode version=$(val APP_VERSION)"
  dc exec -T db psql -XAt -v ON_ERROR_STOP=1 -U "$role" -d "$db" -c 'SELECT version FROM schema_migrations ORDER BY version'
} >"$stage/VERSION"
echo 'Keep matching APP_SECRET and CARD_ENCRYPTION_KEY. Run bash scripts/restore.sh --dry-run --file BACKUP.enc first.' >"$stage/RESTORE"
COPYFILE_DISABLE=1 tar -C "$stage" -cf - VERSION RESTORE database.dump | crypt seal >"$stage/archive"
out="backups/$mode-$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 3).enc"
mv "$stage/archive" "$out"
echo "$out"
