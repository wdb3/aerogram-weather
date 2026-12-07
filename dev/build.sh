#!/bin/sh
# Builds the live page (../index.html) and a preview (dev/preview.html, not committed) with
# GRID_BETA on (winds-by-hour table). Run from anywhere: sh dev/build.sh
D=$(cd "$(dirname "$0")" && pwd)
cat "$D/src/a_head.html" "$D/src/b_core.js" "$D/src/c_render1.js" "$D/src/d_render2.js" "$D/src/e_app.js" > "$D/../index.html"
sed -e 's#const MAP_BETA = /\*MAP_BETA\*/false;#const MAP_BETA = /*MAP_BETA*/true;#' \
    -e 's#const GRID_BETA = /\*GRID_BETA\*/false;#const GRID_BETA = /*GRID_BETA*/true;#' "$D/../index.html" > "$D/preview.html"
echo "built index.html and dev/preview.html ($(grep -o "APP_VERSION = '[0-9.]*'" "$D/../index.html"))"
