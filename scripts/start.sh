#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
IMAGE_NAME="game-battleship-dev"
CONTAINER_NAME="game-battleship-dev"
ENV_FILE="${PROJECT_DIR}/.env"
DEFAULT_PORT=6543

usage() {
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Start the game-battleship container."
  echo ""
  echo "Options:"
  echo "  -p, --port PORT    Host port to bind (default: ${DEFAULT_PORT}, or PORT from .env)"
  echo "  -d, --detach       Run in background (default)"
  echo "  -f, --foreground   Run in foreground (attached, logs stream to terminal)"
  echo "  -h, --help         Show this help"
  exit 0
}

DETACH="-d"
PORT_OVERRIDE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    -p|--port) PORT_OVERRIDE="$2"; shift 2 ;;
    -d|--detach) DETACH="-d"; shift ;;
    -f|--foreground) DETACH=""; shift ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

if podman container exists "$CONTAINER_NAME" 2>/dev/null; then
  STATE=$(podman inspect --format '{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null || true)
  if [ "$STATE" = "running" ]; then
    echo ">> Container already running: ${CONTAINER_NAME}"
    exit 0
  fi
  echo ">> Removing stopped container: ${CONTAINER_NAME}"
  podman rm -f "$CONTAINER_NAME" >/dev/null 2>&1
fi

if ! podman image exists "$IMAGE_NAME" 2>/dev/null; then
  echo ">> Image not found. Run install.sh first."
  exit 1
fi

if [ -n "$PORT_OVERRIDE" ]; then
  HOST_PORT="$PORT_OVERRIDE"
elif [ -f "$ENV_FILE" ]; then
  HOST_PORT=$(grep -E '^PORT=' "$ENV_FILE" | cut -d= -f2 | tr -d '[:space:]')
  HOST_PORT="${HOST_PORT:-$DEFAULT_PORT}"
else
  HOST_PORT="$DEFAULT_PORT"
fi

echo ">> Starting container: ${CONTAINER_NAME} on port ${HOST_PORT}"
podman run \
  --name "$CONTAINER_NAME" \
  --rm \
  $DETACH \
  -p "${HOST_PORT}:6543" \
  --env-file "$ENV_FILE" \
  "$IMAGE_NAME"

if [ -n "$DETACH" ]; then
  echo ">> Container started: http://localhost:${HOST_PORT}"
fi
