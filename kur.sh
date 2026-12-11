#!/usr/bin/env bash
set -euo pipefail

REQUIRED_NODE_MAJOR=22

fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit 1
}

cd "$(dirname "$0")"

command -v node >/dev/null 2>&1 || fail "node not found (required: node >= ${REQUIRED_NODE_MAJOR})"
command -v npm >/dev/null 2>&1 || fail "npm not found"

node_major="$(node -p 'process.versions.node.split(".")[0]')"
case "$node_major" in
  ''|*[!0-9]*) fail "could not read the node version" ;;
esac
if [ "$node_major" -lt "$REQUIRED_NODE_MAJOR" ]; then
  fail "node >= ${REQUIRED_NODE_MAJOR} required, found: $(node -v)"
fi

if [ -f package-lock.json ]; then
  npm ci || npm install
else
  npm install
fi

if ! npx playwright install --with-deps; then
  if [ -t 0 ]; then
    fail "playwright browser/dependency install failed (see the error above)"
  fi
  printf 'WARNING: sudo needs an interactive terminal, skipping system dependencies.\n' >&2
  printf 'WARNING: installing browsers only, not system libraries.\n' >&2
  npx playwright install || fail "playwright browser install failed"
  printf 'WARNING: a system library may be missing. Run manually in a terminal: npx playwright install --with-deps\n' >&2
fi

command -v node >/dev/null 2>&1 || fail "missing dependency: node"
command -v npx >/dev/null 2>&1 || fail "missing dependency: npx"
[ -x node_modules/.bin/playwright ] || fail "missing dependency: playwright"
npx --no-install playwright --version >/dev/null 2>&1 || fail "could not run playwright"

printf 'OK: node %s, npx %s, playwright %s\n' "$(node -v)" "$(npx --version)" "$(npx --no-install playwright --version | awk '{print $NF}')"
