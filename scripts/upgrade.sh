#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
ops "${1:-production}"
image=$(dc images -q app | head -1)
[[ -n $image ]] || die 'No current image'
bash scripts/backup.sh "$mode"
docker tag "$image" "return-address-$mode:previous"
dc build app
dc up -d --no-build --wait app
bash scripts/smoke-test.sh "$mode"
