#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="game-battleship-dev"

usage() {
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Stop the game-battleship container."
  echo ""
  echo "Options:"
  echo "  -t, --timeout SEC   Seconds to wait before killing (default: 10)"
  echo "  -h, --help          Show this help"
  exit 0
}

TIMEOUT=10

while [[ $# -gt 0 ]]; do
  case "$1" in
    -t|--timeout) TIMEOUT="$2"; shift 2 ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

if ! podman container exists "$CONTAINER_NAME" 2>/dev/null; then
  echo ">> Container not running: ${CONTAINER_NAME}"
  exit 0
fi

echo ">> Stopping container: ${CONTAINER_NAME} (timeout: ${TIMEOUT}s)"
podman stop -t "$TIMEOUT" "$CONTAINER_NAME" >/dev/null 2>&1 || true
podman rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
echo ">> Container stopped"
