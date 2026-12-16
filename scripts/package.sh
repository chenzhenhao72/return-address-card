#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -z $(git status --porcelain) ]] || { echo 'Commit changes before packaging' >&2;exit 1; }
out="../return-address-card-release"
mkdir -p "$out"
name=return-address-card-v1.0.0
node qa/release.mjs
paths=(.editorconfig .dockerignore .env.example .gitattributes .github .gitignore Dockerfile compose*.yml README*.md CHANGELOG*.md CONTRIBUTING*.md SECURITY*.md THIRD_PARTY_NOTICES*.md LICENSE database deploy docs qa render scripts server web)
git archive --prefix="$name/" -o "$out/$name.zip" HEAD -- "${paths[@]}"
git archive --prefix="$name/" -o "$out/$name.tar.gz" HEAD -- "${paths[@]}"
cd "$out"
shasum -a 256 "$name.zip" "$name.tar.gz" > SHA256SUMS
shasum -a 256 -c SHA256SUMS
