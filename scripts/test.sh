#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

usage() {
  cat <<USAGE
Usage: scripts/test.sh [--rebuild] [-h|--help]

Run 'bun test' in a one-off container (podman run --rm ${IMAGE}).
Builds the image first if it does not exist.

Options:
  --rebuild    Always rebuild the image first
  -h, --help   Show this help

${COMMON_ENV_HELP}
USAGE
}

REBUILD=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --rebuild) REBUILD=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage_error "unknown option: $1" ;;
  esac
done

require_podman
if [[ "$REBUILD" -eq 1 ]] || ! podman image exists "$IMAGE"; then
  "${SCRIPTS_DIR}/build.sh"
fi
podman run --rm --label "$LABEL" --label "$INSTANCE_LABEL" "$IMAGE" bun test
