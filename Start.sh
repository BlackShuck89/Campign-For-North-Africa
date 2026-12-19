#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo 'Install Node.js 24 LTS from https://nodejs.org/ and reopen the terminal.' >&2
  exit 1
fi
exec node start.mjs "$@"
