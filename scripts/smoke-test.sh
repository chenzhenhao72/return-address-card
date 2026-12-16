#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
load "${1:-demo}"
if [[ $mode == development ]]; then curl -fsS "http://127.0.0.1:$(val APP_PORT)/healthz"
else dc exec -T app node server/health.mjs;fi
