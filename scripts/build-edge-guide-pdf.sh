#!/usr/bin/env bash
# Rebuild guides/how-to-verify-an-edge.pdf from scripts/edge-guide-print.html.
# Requires Chrome or Chromium and fontTools. Does not publish anything.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HTML="$ROOT/scripts/edge-guide-print.html"
OUT="$ROOT/guides/how-to-verify-an-edge.pdf"
FONT_DIR="$ROOT/scripts/guide-fonts"
mkdir -p "$FONT_DIR" "$ROOT/guides"

copy_font() {
  local dest="$1"; shift
  local src
  for src in "$@"; do
    if [[ -f "$src" ]]; then
      cp "$src" "$dest"
      return 0
    fi
  done
  return 1
}

if [[ ! -f "$FONT_DIR/Archivo.ttf" ]]; then
  copy_font "$FONT_DIR/Archivo.ttf" \
    /usr/share/fonts/truetype/sand-box/google/Archivo/Archivo-VariableFont_wdth,wght.ttf \
    /usr/share/fonts/truetype/Archivo/Archivo-VariableFont_wdth,wght.ttf || {
      echo "Archivo font not found" >&2; exit 1
    }
fi
if [[ ! -f "$FONT_DIR/PublicSans.ttf" ]]; then
  copy_font "$FONT_DIR/PublicSans.ttf" \
    "/usr/share/fonts/truetype/sand-box/google/Public Sans/PublicSans-VariableFont_wght.ttf" \
    /usr/share/fonts/truetype/publicsans/PublicSans-Regular.ttf || {
      echo "Public Sans font not found" >&2; exit 1
    }
fi

python3 - "$FONT_DIR" << 'PY'
from fontTools.varLib import instancer
from fontTools.ttLib import TTFont
from pathlib import Path
import sys
font_dir = Path(sys.argv[1])
def inst(src, dest, axes):
    font = instancer.instantiateVariableFont(TTFont(str(font_dir / src)), axes, overlap=True)
    font.save(str(font_dir / dest))
inst("PublicSans.ttf", "PublicSans-Regular.ttf", {"wght": 400})
inst("PublicSans.ttf", "PublicSans-SemiBold.ttf", {"wght": 600})
inst("Archivo.ttf", "Archivo-Bold.ttf", {"wght": 700, "wdth": 100})
inst("Archivo.ttf", "Archivo-ExtraBold.ttf", {"wght": 800, "wdth": 100})
inst("Archivo.ttf", "Archivo-Black.ttf", {"wght": 900, "wdth": 100})
PY

CHROME="${CHROME:-}"
if [[ -z "$CHROME" ]]; then
  for c in google-chrome google-chrome-stable chromium chromium-browser; do
    if command -v "$c" >/dev/null 2>&1; then CHROME="$(command -v "$c")"; break; fi
  done
fi
[[ -n "$CHROME" ]] || { echo "Chrome/Chromium not found" >&2; exit 1; }

"$CHROME" --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files \
  --no-pdf-header-footer --run-all-compositor-stages-before-draw --virtual-time-budget=4000 \
  --print-to-pdf="$OUT" "file://$HTML"

if command -v pdfinfo >/dev/null 2>&1; then
  pdfinfo "$OUT" | sed -n 's/^Pages:\s*/pages: /p'
fi
ls -l "$OUT"
