#!/usr/bin/env bash
# Preflight: is this environment ready for a wedding-scale dry-run (300–500 files)?
# Does not upload files — verifies env, schema files, and optional fixture kit.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -f .env.local ]; then
  set -a
  # shellcheck disable=SC1091
  source .env.local
  set +a
fi

ok=0
warn=0
fail=0

pass() { echo "  OK  $1"; ok=$((ok + 1)); }
note() { echo "  !!  $1"; warn=$((warn + 1)); }
bad()  { echo "  XX  $1"; fail=$((fail + 1)); }

echo "=== Pofo wedding-scale dry-run readiness ==="
echo

# Reuse design-partner core checks
if [ -n "${NEXT_PUBLIC_SUPABASE_URL:-}" ] && [ -n "${NEXT_PUBLIC_SUPABASE_ANON_KEY:-}" ]; then
  if echo "${NEXT_PUBLIC_SUPABASE_URL}" | grep -q 'your-project'; then
    bad "NEXT_PUBLIC_SUPABASE_URL still placeholder"
  else
    pass "Supabase URL + anon key set"
  fi
else
  bad "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY"
fi

if [ -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ] && [ "${SUPABASE_SERVICE_ROLE_KEY}" != "your-service-role-key" ]; then
  pass "SUPABASE_SERVICE_ROLE_KEY set (client signed URLs + proofing)"
else
  bad "SUPABASE_SERVICE_ROLE_KEY missing — client gallery / proofing will fail"
fi

APP="${NEXT_PUBLIC_APP_URL:-}"
if [ -z "$APP" ]; then
  note "NEXT_PUBLIC_APP_URL unset (defaults to http://localhost:3310)"
elif echo "$APP" | grep -qE 'localhost:3310|https://'; then
  pass "NEXT_PUBLIC_APP_URL=$APP"
else
  note "NEXT_PUBLIC_APP_URL=$APP — prefer app.pofo.work for mobile client test"
fi

if [ -n "${RESEND_API_KEY:-}" ]; then
  pass "RESEND_API_KEY set (photographer proofing email)"
else
  note "RESEND_API_KEY unset — proofing submit still works; no email"
fi

# Schema files required for RAW + proofing + display URLs
for f in \
  supabase/schema.sql \
  supabase/storage.sql \
  supabase/features-raw-pipeline.sql \
  supabase/features-proofing-complete.sql \
  supabase/features-display-urls.sql \
  supabase/features-project-memory.sql \
  supabase/features-project-tags.sql \
  supabase/features-teams.sql \
  supabase/features-team-shots-access.sql
do
  if [ -f "$f" ]; then
    pass "repo has $f"
  else
    bad "missing $f"
  fi
done

FIXTURE_DIR="${POFO_WEDDING_FIXTURES:-$ROOT/.tmp/wedding-fixtures}"
if [ -d "$FIXTURE_DIR" ]; then
  jpeg_n=$(find "$FIXTURE_DIR" -type f \( -iname '*.jpg' -o -iname '*.jpeg' \) 2>/dev/null | wc -l | tr -d ' ')
  raw_n=$(find "$FIXTURE_DIR" -type f \( -iname '*.cr3' -o -iname '*.cr2' -o -iname '*.nef' -o -iname '*.arw' -o -iname '*.dng' \) 2>/dev/null | wc -l | tr -d ' ')
  if [ "$jpeg_n" -ge 300 ]; then
    pass "fixtures: $jpeg_n JPEGs (+ $raw_n RAW) in $FIXTURE_DIR"
  elif [ "$jpeg_n" -gt 0 ]; then
    note "fixtures: only $jpeg_n JPEGs (need ≥300). Run: bun run fixtures:wedding"
  else
    note "no fixtures yet. Run: bun run fixtures:wedding"
  fi
else
  note "no fixture dir. Run: bun run fixtures:wedding"
fi

echo
echo "=== Manual acceptance (docs/TEST.md) ==="
echo "  [ ] 300–500 mixed JPEG/RAW upload completes"
echo "  [ ] Client mobile proofing + I'm done selecting"
echo "  [ ] Photographer notified (or graceful no-email)"
echo "  [ ] RAW/JPEG download permission + expiry correct"
echo "  [ ] Pending previews don't crash gallery"
echo
echo "=== Result: $ok ok · $warn warnings · $fail failures ==="
if [ "$fail" -gt 0 ]; then
  echo "Fix failures before the wedding-scale dry-run."
  exit 1
fi
echo "Env ready. Follow docs/TEST.md acceptance checklist on a real device."
exit 0
