#!/usr/bin/env bash
set -euo pipefail

IMAGE_NAME="game-battleship-dev"
CONTAINER_NAME="game-battleship-dev"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

usage() {
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Full teardown — stop container, remove container, remove image."
  echo ""
  echo "Options:"
  echo "  --keep-image   Stop and remove container but keep the image"
  echo "  -h, --help     Show this help"
  exit 0
}

KEEP_IMAGE=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --keep-image) KEEP_IMAGE=true; shift ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

echo ">> Stopping container: ${CONTAINER_NAME}"
podman stop -t 5 "$CONTAINER_NAME" >/dev/null 2>&1 || true
podman rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
echo ">> Container removed"

if [ "$KEEP_IMAGE" = false ]; then
  echo ">> Removing image: ${IMAGE_NAME}"
  podman rmi -f "$IMAGE_NAME" >/dev/null 2>&1 || true
  echo ">> Image removed"
else
  echo ">> Image kept: ${IMAGE_NAME}"
fi

echo ">> Teardown complete"
