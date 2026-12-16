#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
load "${1:-demo}"
echo "Return Address Card v$(val APP_VERSION) / $mode"
dc ps
echo "Home: $(val APP_ORIGIN)"
echo "Admin: $(val APP_ORIGIN)/admin"
