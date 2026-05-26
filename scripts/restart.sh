#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

usage() {
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Restart the game-battleship container (stop + start)."
  echo "All start.sh options are passed through."
  echo ""
  echo "Options:"
  echo "  -p, --port PORT    Host port to bind"
  echo "  -f, --foreground   Run in foreground"
  echo "  -h, --help         Show this help"
  exit 0
}

for arg in "$@"; do
  if [ "$arg" = "-h" ] || [ "$arg" = "--help" ]; then
    usage
  fi
done

"${SCRIPT_DIR}/stop.sh"
"${SCRIPT_DIR}/start.sh" "$@"
