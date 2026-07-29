#!/usr/bin/env bash
# Generate a synthetic wedding-scale upload kit (tiny JPEGs + paired RAW stubs).
# Default: 400 pairs = 800 files. Override with COUNT=500 bun run fixtures:wedding
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${POFO_WEDDING_FIXTURES:-$ROOT/.tmp/wedding-fixtures}"
COUNT="${COUNT:-400}"

mkdir -p "$OUT"
rm -f "$OUT"/*.{jpg,JPG,cr3,CR3} 2>/dev/null || true

# Minimal valid JPEG (1×1 pixel)
JPEG_B64="/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z"

echo "Generating $COUNT JPEG + RAW pairs → $OUT"
i=1
while [ "$i" -le "$COUNT" ]; do
  name=$(printf "DSC_%04d" "$i")
  echo "$JPEG_B64" | base64 -d > "$OUT/${name}.jpg"
  # Empty RAW stub — enough to exercise pairing + size accounting; not a real CR3
  printf 'POFO_RAW_STUB' > "$OUT/${name}.CR3"
  i=$((i + 1))
done

jpeg_n=$(find "$OUT" -type f -iname '*.jpg' | wc -l | tr -d ' ')
raw_n=$(find "$OUT" -type f -iname '*.cr3' | wc -l | tr -d ' ')
echo "Done: $jpeg_n JPEGs · $raw_n RAW stubs"
echo "Upload folder in the dashboard: $OUT"
echo "Then run the acceptance checklist in docs/TEST.md"
