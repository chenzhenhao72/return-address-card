#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
load "${1:-demo}"
dc stop
