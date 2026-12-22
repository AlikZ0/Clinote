#!/usr/bin/env bash
#
# Restore drill (docs/deployment.md §6): proves that a dump of the database can
# be turned back into the same database.
#
#   DATABASE_URL=postgres://… scripts/restore-drill.sh
#
# Reads the source and never writes to it. The copy is restored into a scratch
# database on the same server, compared, and dropped; the role therefore needs
# CREATEDB, and the server needs room for a second copy.
#
# Run it against a quiet database or a restored snapshot. Rows written between
# the dump and the count show up as a difference.
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to the database to test}"

scratch="clinote_restore_drill_$(date +%s)_$$"
workdir="$(mktemp -d)"
base="${DATABASE_URL%%\?*}"
query=""
[[ "$DATABASE_URL" == *\?* ]] && query="?${DATABASE_URL#*\?}"
scratch_url="${base%/*}/${scratch}${query}"

cleanup() {
  psql "$DATABASE_URL" -qc "DROP DATABASE IF EXISTS \"$scratch\"" || true
  rm -rf "$workdir"
}
trap cleanup EXIT

# Exact row counts for every table, plus the list of applied migrations.
fingerprint() {
  psql "$1" -v ON_ERROR_STOP=1 -qAt <<'SQL'
SELECT table_name || ' ' ||
       (xpath('/row/n/text()',
              query_to_xml(format('SELECT count(*) AS n FROM public.%I', table_name),
                           false, true, '')))[1]::text
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
SELECT 'migration ' || name FROM schema_migrations ORDER BY name;
SQL
}

started=$SECONDS
pg_dump "$DATABASE_URL" --format=custom --file="$workdir/dump"
fingerprint "$DATABASE_URL" > "$workdir/source"

psql "$DATABASE_URL" -qc "CREATE DATABASE \"$scratch\""
pg_restore --exit-on-error --no-owner --no-privileges --dbname="$scratch_url" "$workdir/dump"
fingerprint "$scratch_url" > "$workdir/restored"

if ! diff -u "$workdir/source" "$workdir/restored"; then
  echo "FAILED: the restored database differs from the source." >&2
  exit 1
fi

echo "OK: $(grep -vc '^migration ' "$workdir/source") tables restored and matched" \
  "in $((SECONDS - started))s ($(du -h "$workdir/dump" | cut -f1) dump)."
