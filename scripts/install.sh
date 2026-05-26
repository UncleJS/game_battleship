#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
IMAGE_NAME="game-battleship-dev"

usage() {
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Build the game-battleship container image."
  echo ""
  echo "Options:"
  echo "  --no-cache    Build without using layer cache"
  echo "  -h, --help    Show this help"
  exit 0
}

NO_CACHE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-cache) NO_CACHE="--no-cache"; shift ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

echo ">> Building image: ${IMAGE_NAME}"
podman build $NO_CACHE -f "${PROJECT_DIR}/Containerfile.dev" -t "$IMAGE_NAME" "$PROJECT_DIR"
echo ">> Image built: ${IMAGE_NAME}"
