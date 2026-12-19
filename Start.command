#!/bin/sh
# Finder sessions may omit the Homebrew binary directories.
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
export PATH
exec sh "$(dirname "$0")/Start.sh" "$@"
