#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

usage() {
  cat <<USAGE
Usage: scripts/build.sh [--no-cache] [-h|--help]

Build the container image (${IMAGE}) with rootless podman.

Options:
  --no-cache   Build without the layer cache
  -h, --help   Show this help

${COMMON_ENV_HELP}
USAGE
}

NO_CACHE=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-cache) NO_CACHE=(--no-cache); shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage_error "unknown option: $1" ;;
  esac
done

require_podman
log "Building ${IMAGE}"
podman build --pull=missing "${NO_CACHE[@]}" -f Containerfile -t "$IMAGE" --label "$LABEL" --label "$INSTANCE_LABEL" .
