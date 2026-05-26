#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

usage() {
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Rebuild the image and restart the container."
  echo "Combines install.sh + restart.sh. All options are passed through."
  echo ""
  echo "Options:"
  echo "  --no-cache         Build without using layer cache"
  echo "  -p, --port PORT    Host port to bind"
  echo "  -f, --foreground   Run in foreground"
  echo "  -h, --help         Show this help"
  exit 0
}

INSTALL_ARGS=()
START_ARGS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage ;;
    --no-cache) INSTALL_ARGS+=("--no-cache"); shift ;;
    -p|--port) START_ARGS+=("$1" "$2"); shift 2 ;;
    -f|--foreground) START_ARGS+=("$1"); shift ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

"${SCRIPT_DIR}/stop.sh"
"${SCRIPT_DIR}/install.sh" "${INSTALL_ARGS[@]+"${INSTALL_ARGS[@]}"}"
"${SCRIPT_DIR}/start.sh" "${START_ARGS[@]+"${START_ARGS[@]}"}"
