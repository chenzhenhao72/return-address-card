#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
load "${1:-demo}"
if [[ $mode == production ]];then
  mkdir -p run
  [[ ! -L run ]] || die "Invalid run directory"
  docker run --rm --network none -v "$PWD/run:/socket" postgres:16-alpine sh -ec 'chown 1000:"$1" /socket; chmod 750 /socket' sh "$(val SOCKET_GID)"
fi
if [[ $mode == development ]];then
  dc up -d db --wait
  npm run build --prefix web
  exec node --env-file=.env.development server/index.mjs
fi
dc up -d --build --wait --wait-timeout 150
