#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../apps/books/public/covers"
for f in *.jpg; do
  w="${f%.jpg}.webp"
  [ "$w" -nt "$f" ] && continue
  magick "$f" -strip -quality 80 "$w"
done
