#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

usage() {
  cat <<USAGE
Usage: scripts/stop.sh [-h|--help]

Stop the container and pod services (${CONTAINER_SERVICE}, ${POD_SERVICE}).
Safe to run when already stopped or not installed.

${COMMON_ENV_HELP}
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    *) usage_error "unknown option: $1" ;;
  esac
done

require_systemd_user
log "Stopping ${NAME}"
systemctl --user stop "$CONTAINER_SERVICE" "$POD_SERVICE" 2>/dev/null || true
