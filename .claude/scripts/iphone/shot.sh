#!/usr/bin/env bash
# Screenshot in WebKit con profilo iPhone 15 Pro (393x852 @3x, touch, UA iOS Safari).
# Uso: shot.sh [URL] [nome-file] [--full-page]   → output/iphone/<nome>.png
set -euo pipefail
export PATH="$HOME/.local/bin:$PATH"
ROOT="$(git rev-parse --show-toplevel)"
URL="${1:-http://127.0.0.1:8093/}"   # app locale (docker-compose, porta 8093)
NAME="${2:-shot-$(date +%H%M%S)}"
EXTRA="${3:-}"
mkdir -p "$ROOT/output/iphone"
OUT="$ROOT/output/iphone/${NAME%.png}.png"
# playwright pinnato: il browser webkit-2388 è quello scaricato da `npx playwright@1.65.2 install webkit`
npx -y playwright@1.65.2 screenshot --device="iPhone 15 Pro" --browser=webkit --wait-for-timeout=1500 $EXTRA "$URL" "$OUT"
echo "$OUT"
