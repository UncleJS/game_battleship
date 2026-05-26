#!/usr/bin/env bash
set -euo pipefail

IMAGE_NAME="game-battleship-dev"
CONTAINER_NAME="game-battleship-dev"

podman build -f Containerfile.dev -t "$IMAGE_NAME" .

podman rm -f "$CONTAINER_NAME" 2>/dev/null || true

podman run \
  --name "$CONTAINER_NAME" \
  --rm \
  -p 6543:6543 \
  --env-file .env \
  "$IMAGE_NAME"
