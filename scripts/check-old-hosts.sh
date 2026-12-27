#!/usr/bin/env bash
# Fails if Neon or Vercel, which Meda has left (docs/adr/0002-own-sign-in.md), is named again. Allowed:
# decision records, migrations already on main (never edited), the lockfile, where other packages
# name them, vendored agent skills, the list of common passwords, where one spells it by chance, and this check.
# Pictures are skipped (-I): their bytes can match by chance.
set -euo pipefail

if git grep --line-number --ignore-case -I -E 'neon|vercel' -- \
  ':!docs/adr' ':!drizzle' ':!package-lock.json' ':!.agents' ':!lib/auth/common-passwords.ts' ':!scripts/check-old-hosts.sh'; then
  echo "Meda no longer uses Neon or Vercel. Remove the lines above." >&2
  exit 1
fi
echo "No trace of Neon or Vercel."
