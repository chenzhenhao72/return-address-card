#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
load "${1:-production}"
[[ $mode != development ]] || die 'Use demo or production'
export APP_IMAGE="return-address-$mode:previous"
docker image inspect "$APP_IMAGE" >/dev/null
dc up -d --no-build --force-recreate --wait --no-deps app
bash scripts/smoke-test.sh "$mode"
