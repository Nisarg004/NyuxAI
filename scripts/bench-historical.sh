#!/usr/bin/env bash
# Re-measures the original 66s -> 38s claim as closely as the repo allows. The sequential code was
# never committed (af2fbeb~1 has no pipeline at all), so this checks out af2fbeb, the first pipeline,
# and applies bench/historical/af2fbeb-sequential.patch to reconstruct it. Results are a
# RECONSTRUCTION, not the original code.
#
# Usage: SOURCE_DB=postgresql://user@localhost:54329/<db with fresh articles and the bench user> \
#        scripts/bench-historical.sh [N]
# Current dependencies are symlinked in, so library versions are newer than in August.
set -euo pipefail

N="${1:-10}"
: "${SOURCE_DB:?Set SOURCE_DB to a local database with fresh articles}"
case "$SOURCE_DB" in
  *@localhost:*|*@127.0.0.1:*) ;;
  *) echo "Refusing a non-local SOURCE_DB" >&2; exit 1 ;;
esac

ROOT="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d)/af2fbeb"
OLD_DB="${SOURCE_DB%/*}/brieff_bench_af2fbeb"
ADMIN_DB="${SOURCE_DB%/*}/postgres"

git -C "$ROOT" worktree add --detach "$WORK" af2fbeb >/dev/null
trap 'git -C "$ROOT" worktree remove --force "$WORK"' EXIT
git -C "$WORK" apply "$ROOT/bench/historical/af2fbeb-sequential.patch"
ln -s "$ROOT/node_modules" "$WORK/node_modules"
cp "$ROOT/.env.local" "$WORK/.env.local"
mkdir -p "$WORK/scripts"
cp "$ROOT/bench/historical/af2fbeb-runner.ts" "$WORK/scripts/af2fbeb-runner.ts"

# The old schema in its own database, holding the same articles as the current benchmark.
psql "$ADMIN_DB" -q -c 'DROP DATABASE IF EXISTS brieff_bench_af2fbeb' -c 'CREATE DATABASE brieff_bench_af2fbeb'
for f in "$WORK"/drizzle/*.sql; do psql "$OLD_DB" -q -v ON_ERROR_STOP=1 -f "$f"; done
copy_table() {
  psql "$SOURCE_DB" -c "\\copy (SELECT $2 FROM $1 $3) TO STDOUT" | psql "$OLD_DB" -c "\\copy $1 ($2) FROM STDIN"
}
copy_table sources "id,sector,name,rss_url,weight,is_active,consecutive_failures" ""
copy_table articles "id,source_id,sector,title,url,author,published_at,excerpt,content_hash,fetched_at" ""
copy_table users "id,email,name,role_title,created_at" "WHERE email = 'bench@nyux.invalid'"
copy_table preferences "id,user_id,sectors,delivery_hour,delivery_minute,timezone,depth,keywords,feedback_profile,next_run_at,is_active" "WHERE user_id = (SELECT id FROM users WHERE email = 'bench@nyux.invalid')"

STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
OUT="$ROOT/bench/results/$STAMP-af2fbeb-reconstruction.json"
(cd "$WORK" && DATABASE_URL="$OLD_DB" RESEND_API_KEY= npx tsx scripts/af2fbeb-runner.ts "$OUT" "$N")
echo "Saved $OUT"
