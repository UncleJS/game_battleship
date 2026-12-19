#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

usage() {
  cat <<USAGE
Usage: scripts/restart.sh [--rebuild] [--no-cache] [-h|--help]

Stop, then start the service.

Options:
  --rebuild    Rebuild the image BEFORE stopping (a failed build leaves the
               running service untouched) and re-render the units
  --no-cache   With --rebuild: build without the layer cache
  -h, --help   Show this help

${COMMON_ENV_HELP}
USAGE
}

REBUILD=0
INSTALL_ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --rebuild) REBUILD=1; shift ;;
    --no-cache) INSTALL_ARGS+=(--no-cache); shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage_error "unknown option: $1" ;;
  esac
done

if [[ "$REBUILD" -eq 1 ]]; then
  "${SCRIPTS_DIR}/install.sh" "${INSTALL_ARGS[@]}"
fi
"${SCRIPTS_DIR}/stop.sh"
"${SCRIPTS_DIR}/start.sh"
