#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

usage() {
  cat <<USAGE
Usage: scripts/start.sh [-w|--wait SEC] [-h|--help]

Start the pod service (${POD_SERVICE}), wait for the port, print the URL.
Requires scripts/install.sh to have run.

Options:
  -w, --wait SEC   Seconds to wait for the app to answer (default: 20)
  -h, --help       Show this help

${COMMON_ENV_HELP}
USAGE
}

WAIT=20
while [[ $# -gt 0 ]]; do
  case "$1" in
    -w|--wait) need_arg "$1" "$#"; WAIT="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) usage_error "unknown option: $1" ;;
  esac
done
[[ "$WAIT" =~ ^[0-9]+$ ]] || usage_error "--wait needs a number"

require_podman
require_systemd_user
[[ -f "$POD_FILE" && -f "$CONTAINER_FILE" ]] || die "units not installed; run scripts/install.sh first"

log "Starting ${POD_SERVICE}"
systemctl --user start "$POD_SERVICE"
# The container unit is pulled in via Pod=; start it explicitly too (idempotent).
systemctl --user start "$CONTAINER_SERVICE"

URL="http://127.0.0.1:${HOST_PORT}/"
up=0
# Probe the app inside the container: the rootless port forwarder accepts host
# connections before bun listens, so a host-side TCP check is not enough.
for ((i = 0; i < WAIT; i++)); do
  if podman exec "$NAME" wget -q -O /dev/null "http://127.0.0.1:${CONTAINER_PORT}/" 2>/dev/null; then up=1; break; fi
  sleep 1
done
[[ "$up" -eq 1 ]] || { warn "app not answering after ${WAIT}s; see: journalctl --user -u ${CONTAINER_SERVICE}"; exit 1; }
log "Battleship is up: ${URL}"
