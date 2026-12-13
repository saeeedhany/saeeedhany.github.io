#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
S=.cache/plate-sources
O=apps/home/public/art
mkdir -p "$O"
magick "$S/optics-diagram.jpg" -resize x900 -negate -modulate 100,95,0 -level 30%,100% -quality 80 "$O/blog.jpg"
magick "$S/fixed-stars.jpg" -resize x900 -negate -modulate 100,80,0 -level 42%,100% -quality 80 "$O/books.jpg"
magick "$S/elephant-clock.jpg" -resize x900 -negate -modulate 100,95,0 -level 30%,100% -quality 80 "$O/work.jpg"
magick "$S/astrolabe.jpg" -resize x900 -level 8%,100% -quality 80 "$O/about.jpg"
magick "$S/observatory.jpg" -resize x900 -modulate 62,80,100 -quality 80 "$O/ask.jpg"
