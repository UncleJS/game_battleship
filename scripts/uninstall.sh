#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

usage() {
  cat <<USAGE
Usage: scripts/uninstall.sh [--purge] [--remove-quadlets] [-h|--help]

Stop services and remove the pod, containers, built image (${IMAGE}), its
dangling layers and the pulled base image (${BASE_IMAGE}, unless another
container still uses it). Kept by default: volumes and Quadlet units.

Options:
  --purge             Also remove labelled/named volumes (none are used today)
  --remove-quadlets   Also remove the rendered units from ${QUADLET_DIR}
  -h, --help          Show this help

${COMMON_ENV_HELP}
USAGE
}

PURGE=0
RM_QUADLETS=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --purge) PURGE=1; shift ;;
    --remove-quadlets) RM_QUADLETS=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage_error "unknown option: $1" ;;
  esac
done

require_podman
require_systemd_user

log "Stopping services"
systemctl --user stop "$CONTAINER_SERVICE" "$POD_SERVICE" 2>/dev/null || true
systemctl --user reset-failed "$CONTAINER_SERVICE" "$POD_SERVICE" 2>/dev/null || true

log "Removing containers and pod"
podman pod rm -f "$NAME" >/dev/null 2>&1 || true
podman rm -f "$NAME" >/dev/null 2>&1 || true

log "Removing image ${IMAGE}"
podman rmi -f "$IMAGE" >/dev/null 2>&1 || true
# Only touch dangling layers carrying our label (never a system-wide prune).
podman image prune -f --filter "label=${INSTANCE_LABEL}" >/dev/null 2>&1 || true
# Intermediate build layers carry the label too but are not "dangling", so prune
# misses them: remove every image (including intermediates) with our instance label.
mapfile -t layers < <(podman images -a --filter "label=${INSTANCE_LABEL}" -q 2>/dev/null | sort -u)
[[ ${#layers[@]} -eq 0 ]] || podman rmi -f "${layers[@]}" >/dev/null 2>&1 || true
# Intermediate layers are removed with the image above. No cache mounts are used,
# so there is no repo-specific build cache; never run a system-wide cache prune.

BASE_KEPT=""
if podman image exists "$BASE_IMAGE"; then
  # Containers using it block removal; images built FROM it make plain rmi refuse.
  if [[ -n "$(podman ps -a --filter "ancestor=${BASE_IMAGE}" --format '{{.ID}}' 2>/dev/null)" ]]; then
    BASE_KEPT="in use by other containers/images"
    log "Skipped base image ${BASE_IMAGE}: ${BASE_KEPT}"
  else
    log "Removing base image ${BASE_IMAGE}"
    podman rmi "$BASE_IMAGE" >/dev/null 2>&1 || { BASE_KEPT="still used by other images"; log "Skipped base image: ${BASE_KEPT}"; }
  fi
fi

if [[ "$PURGE" -eq 1 ]]; then
  log "Removing volumes"
  # Only this instance: its instance label or its exact name (never other JOB instances).
  mapfile -t vols < <(podman volume ls --filter "label=${INSTANCE_LABEL}" --format '{{.Name}}' 2>/dev/null; podman volume ls --format '{{.Name}}' 2>/dev/null | grep -Fx "$NAME" || true)
  for v in "${vols[@]}"; do [[ -n "$v" ]] && podman volume rm -f "$v" >/dev/null 2>&1 || true; done
else
  log "Kept volumes (use --purge to remove)"
fi

if [[ "$RM_QUADLETS" -eq 1 ]]; then
  log "Removing Quadlet units"
  rm -f "$POD_FILE" "$CONTAINER_FILE"
  systemctl --user daemon-reload
  systemctl --user reset-failed "$CONTAINER_SERVICE" "$POD_SERVICE" 2>/dev/null || true
else
  log "Kept Quadlet units in ${QUADLET_DIR} (use --remove-quadlets to remove)"
fi

# ---- leftover check ----
left=()
add() { [[ -z "$2" ]] || left+=("$1: $2"); }
add "containers" "$(podman ps -a --format '{{.Names}}' | grep -Fx "$NAME" || true)"
add "containers(label)" "$(podman ps -a --filter "label=${INSTANCE_LABEL}" --format '{{.Names}}' || true)"
add "pods" "$(podman pod ls --format '{{.Name}}' | grep -Fx "$NAME" || true)"
add "images" "$(podman images --format '{{.Repository}}:{{.Tag}}' | grep -F "localhost/${NAME}:" || true)"
add "image layers" "$(podman images -a --filter "label=${INSTANCE_LABEL}" -q | sort -u | tr '\n' ' ' | sed 's/ $//' || true)"
add "networks" "$(podman network ls --format '{{.Name}}' | grep -Fx "$NAME" || true)"
add "secrets" "$(podman secret ls --format '{{.Name}}' | grep -Fx "$NAME" || true)"
if [[ "$PURGE" -eq 1 ]]; then
  add "volumes" "$(podman volume ls --format '{{.Name}}' | grep -Fx "$NAME" || true)"
fi
if [[ "$RM_QUADLETS" -eq 1 ]]; then
  for f in "$POD_FILE" "$CONTAINER_FILE"; do [[ ! -e "$f" ]] || left+=("unit file: $f"); done
fi
if [[ "$PURGE" -eq 1 && "$RM_QUADLETS" -eq 1 && -z "$BASE_KEPT" ]]; then
  add "base image" "$(podman images --format '{{.Repository}}:{{.Tag}}' | grep -F "${BASE_IMAGE}" || true)"
fi

if [[ ${#left[@]} -gt 0 ]]; then
  warn "leftovers found:"
  printf '  %s\n' "${left[@]}" >&2
  exit 1
fi
log "Clean: nothing of ${NAME} remains (beyond items kept as noted)"
