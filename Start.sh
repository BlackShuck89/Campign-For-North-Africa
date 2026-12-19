#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ -f ./runtime/node ]; then
  chmod +x ./runtime/node ./runtime/cloudflared
  PATH="$PWD/runtime:$PATH"
  export PATH
fi
if ! command -v node >/dev/null 2>&1; then
  echo 'Use a portable build or install Node.js 24 LTS from https://nodejs.org/.' >&2
  exit 1
fi
if [ "$#" -eq 0 ]; then set -- --gui; fi
exec node start.mjs "$@"
