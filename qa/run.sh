#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for f in scripts/*.sh qa/*.sh;do bash -n "$f";done
for f in server/*.mjs render/*.mjs scripts/*.mjs qa/*.mjs;do node --check "$f";done
npm test --prefix web
npm run build --prefix web
npm test --prefix server
npm test --prefix render
npm run test:browser --prefix web
