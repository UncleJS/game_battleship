#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

usage() {
  cat <<USAGE
Usage: scripts/install.sh [--no-cache] [--skip-build] [-h|--help]

Check prerequisites, build the image, render the Quadlet templates from quadlet/
into ${QUADLET_DIR}, and run 'systemctl --user daemon-reload'.
Does not start the service (use scripts/start.sh).

Options:
  --no-cache     Build without the layer cache
  --skip-build   Do not build the image
  -h, --help     Show this help

${COMMON_ENV_HELP}
USAGE
}

BUILD_ARGS=()
SKIP_BUILD=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-cache) BUILD_ARGS+=(--no-cache); shift ;;
    --skip-build) SKIP_BUILD=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage_error "unknown option: $1" ;;
  esac
done

require_podman
require_systemd_user

[[ "$SKIP_BUILD" -eq 1 ]] || "${SCRIPTS_DIR}/build.sh" "${BUILD_ARGS[@]}"

render() { # template dest
  sed -e "s|@NAME@|${NAME}|g" -e "s|@IMAGE@|${IMAGE}|g" -e "s|@HOST_PORT@|${HOST_PORT}|g" "$1" > "$2"
}

mkdir -p "$QUADLET_DIR"
log "Installing units to ${QUADLET_DIR}"
render quadlet/game-battleship.pod "$POD_FILE"
render quadlet/game-battleship.container "$CONTAINER_FILE"
systemctl --user daemon-reload
log "Installed ${NAME} (host port ${HOST_PORT}). Start with scripts/start.sh"
