#!/usr/bin/env bash
set -euo pipefail

REQUIRED_NODE_MAJOR=20

fail() {
  printf 'HATA: %s\n' "$1" >&2
  exit 1
}

cd "$(dirname "$0")"

command -v node >/dev/null 2>&1 || fail "node bulunamadi (gerekli: node >= ${REQUIRED_NODE_MAJOR})"
command -v npm >/dev/null 2>&1 || fail "npm bulunamadi"

node_major="$(node -p 'process.versions.node.split(".")[0]')"
case "$node_major" in
  ''|*[!0-9]*) fail "node surumu okunamadi" ;;
esac
if [ "$node_major" -lt "$REQUIRED_NODE_MAJOR" ]; then
  fail "node >= ${REQUIRED_NODE_MAJOR} gerekli, bulunan: $(node -v)"
fi

if [ -f package-lock.json ]; then
  npm ci || npm install
else
  npm install
fi

if ! npx playwright install --with-deps; then
  if [ -t 0 ]; then
    fail "playwright tarayici/bagimlilik kurulumu basarisiz (yukarida hata var)"
  fi
  printf 'UYARI: sudo etkilesimli terminal gerektiriyor, sistem bagimliliklari atlaniyor.\n' >&2
  printf 'UYARI: taraycilar kuruluyor, sistem kutuphaneleri kurulmuyor.\n' >&2
  npx playwright install || fail "playwright tarayici kurulumu basarisiz"
  printf 'UYARI: eksik sistem kutuphanesi olabilir. Terminalde elle calistir: npx playwright install --with-deps\n' >&2
fi

command -v node >/dev/null 2>&1 || fail "eksik bagimlilik: node"
command -v npx >/dev/null 2>&1 || fail "eksik bagimlilik: npx"
[ -x node_modules/.bin/playwright ] || fail "eksik bagimlilik: playwright"
npx --no-install playwright --version >/dev/null 2>&1 || fail "playwright calistirilamadi"

printf 'OK: node %s, npx %s, playwright %s\n' "$(node -v)" "$(npx --version)" "$(npx --no-install playwright --version | awk '{print $NF}')"
