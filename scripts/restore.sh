#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
action=; input=; target=; selected=
while [[ $# -gt 0 ]];do
  case "$1" in
    --dry-run) action=dry; shift;;
    --file) input=$2;shift 2;;
    --target) target=$2;shift 2;;
    --mode) selected=$2;shift 2;;
    *) die 'Use --file PATH with --dry-run or --target DB --mode MODE';;
  esac
done
[[ -f "$input" ]] || die 'Missing backup file'
if [[ $action == dry ]]; then
  [[ -z $target ]] || die 'Do not combine dry-run and target'
  if [[ -z $selected ]]; then case "$(basename "$input")" in demo-*) selected=demo;; *) selected=production;; esac;fi
else
  [[ -n $selected && -n $target ]] || die 'Specify --mode and --target'
fi
ops "$selected"
stage=$(mktemp -d backups/.restore.XXXXXX)
temp=rac_check_$(openssl rand -hex 6)
created=no
cleanup(){
  rm -f "$stage/archive"; rmdir "$stage"
  if [[ $created == yes ]];then dc exec -T db dropdb --if-exists -U postgres "$temp"; fi
}
trap cleanup EXIT
crypt open <"$input" >"$stage/archive"
tar -xOf "$stage/archive" VERSION | grep -q "^mode=$mode " || die 'Backup mode mismatch'
dc exec -T db createdb -U postgres -O "$role" "$temp" </dev/null
created=yes
dc exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c "REVOKE ALL ON DATABASE \"$temp\" FROM PUBLIC" </dev/null
tar -xOf "$stage/archive" database.dump | dc exec -T db pg_restore --single-transaction --no-owner --no-privileges -U "$role" -d "$temp"
dc run --rm -T --no-deps app node server/check-restore.mjs "$temp" </dev/null
if [[ $action == dry ]];then echo 'Dry run OK'; exit 0;fi
[[ $target == "$db" ]] || die 'Target mismatch'
read -r -p "Enter $project to confirm downtime: " confirm
[[ $confirm == "$project" ]] || die 'Cancelled'
read -r -p "Enter RESTORE $db to replace data: " confirm
[[ $confirm == "RESTORE $db" ]] || die 'Cancelled'
old="rac_previous_${temp#rac_check_}"
dc stop app
trap 'cleanup; dc start app' EXIT
bash scripts/backup.sh "$mode"
dc exec -T db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
BEGIN;
ALTER DATABASE "$db" RENAME TO "$old";
ALTER DATABASE "$temp" RENAME TO "$db";
COMMIT;
SQL
created=no
echo "Previous database retained as $old"
dc up -d --no-build --wait app
