#!/bin/sh
# CI gate. Run in a clean directory and set BRIDGE to a trusted offline Node script.
set -eu
case "${BRIDGE:-}" in
  /*) test -f "$BRIDGE" && test -r "$BRIDGE" || {
    echo "Inconclusive. BRIDGE is missing or unreadable." >&2
    exit 2
  } ;;
  *) echo "Inconclusive. Set BRIDGE to an absolute host bridge path." >&2; exit 2 ;;
esac
if [ "$#" -lt 1 ]; then
  echo "Usage: BRIDGE=/absolute/bridge.mjs sh offline.sh /absolute/package.tgz [host args...]" >&2
  exit 64
fi
archive=$1
shift
if ! npm install --prefix "$(pwd -P)" --offline --ignore-scripts --no-audit --no-fund "$archive" >&2; then
  echo "Inconclusive. Offline install failed." >&2
  exit 2
fi
exec ./node_modules/.bin/turndrill check --json -- node "$BRIDGE" "$@"
