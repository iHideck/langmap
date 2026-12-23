#!/usr/bin/env bash
# 文字と言語の対応表の字だけを入れた Noto Sans を public/fonts/ に作る。public/data/letters.json の字が増えたら流す。
#   scripts/subset-letter-font.sh <NotoSans[wdth,wght].ttf>
# fonttools と brotli が要る（pip install fonttools brotli）。元のフォントは google/fonts の ofl/notosans にある
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fonttools varLib.instancer "$1" wdth=100 wght=400:700 -o "$tmp/font.ttf"
mkdir -p "$root/public/fonts"
pyftsubset "$tmp/font.ttf" --text-file="$root/public/data/letters.json" --layout-features='ccmp,locl,mark,mkmk,kern' \
  --flavor=woff2 --output-file="$root/public/fonts/noto-sans-letters.woff2"
