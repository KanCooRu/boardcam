#!/usr/bin/env bash
# Restores a dump made by backup-db.sh into a database, and shows what arrived.
#
#   scripts/restore-db.sh <dump> <target database address>
#
#   <dump>     a file (game-....sql.gz or .sql.gz.enc), or s3://bucket/db/game-....sql.gz
#   <target>   postgres://user:password@host:5432/dbname   The database must exist and be EMPTY.
#
# Practice run (do this before launch and every few months) - restore last night's dump into a scratch
# database next to the test database, look at the numbers, drop it:
#   docker compose exec postgres psql -U game_app -d game -c "CREATE DATABASE restore_check TEMPLATE template0 LC_COLLATE 'C'"
#   scripts/restore-db.sh /home/app/backups/game-20260101-1900.sql.gz postgres://game_app:<password>@postgres:5432/restore_check
#   docker compose exec postgres psql -U game_app -d game -c "DROP DATABASE restore_check"
#
# After a real loss: create a new empty database (README, step 3), restore into it, point DATABASE_URL in
# .env at it on every server, then "docker compose up -d".
# The script refuses to write into the database .env points at, and into a database that already has tables.
set -euo pipefail
umask 077
DUMP="${1:-}"; TARGET="${2:-}"
[ -n "$DUMP" ] && [ -n "$TARGET" ] || { sed -n '2,17p' "$0"; exit 2; }
cd "$(dirname "$0")/.."
[ -f .env ] && { set -a; . ./.env; set +a; }
strip() { printf '%s' "${1%%\?*}"; }
if [ -n "${DATABASE_URL:-}" ] && [ "$(strip "$TARGET")" = "$(strip "$DATABASE_URL")" ]; then
  echo "The target is the live database (.env DATABASE_URL). Restore into a new, empty database instead."; exit 1
fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/game-restore.XXXXXXXX")"
trap 'rm -rf "$WORK"' EXIT
case "$DUMP" in
  s3://*) aws s3 cp "$DUMP" "$WORK/$(basename "$DUMP")" --only-show-errors --region "${AWS_REGION:-ap-northeast-2}"; DUMP="$WORK/$(basename "$DUMP")" ;;
esac
[ -s "$DUMP" ] || { echo "No such dump: $DUMP"; exit 1; }
case "$DUMP" in
  *.enc)
    : "${BACKUP_PASSPHRASE_FILE:?This dump is encrypted: set BACKUP_PASSPHRASE_FILE to the passphrase file used by backup-db.sh}"
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$DUMP" -out "$WORK/dump.sql.gz"
    DUMP="$WORK/dump.sql.gz" ;;
esac
gzip -t "$DUMP"
NETWORK="$(docker network ls --format '{{.Name}}' | grep -x nebula_default || true)"
export PGURL="$TARGET"
sql() { docker run --rm -i ${NETWORK:+--network "$NETWORK"} -e PGURL postgres:16 sh -c 'psql "$PGURL" -v ON_ERROR_STOP=1 -q -At "$@"' sh "$@"; }
TABLES="$(sql -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")"
[ "$TABLES" = 0 ] || { echo "The target database already has $TABLES table(s). Restore into an empty database."; exit 1; }
echo "Restoring $(basename "$DUMP") ..."
# One transaction: either everything arrives or the target stays empty.
zcat "$DUMP" | sql --single-transaction >/dev/null
echo "Restored. What is in it now:"
sql -F ' ' -c "SELECT 'players with a name:', count(*)::text FROM nicknames
UNION ALL SELECT 'saves:', count(*)::text FROM player_saves
UNION ALL SELECT 'guilds:', count(*)::text FROM chat_guilds
UNION ALL SELECT 'schema files applied:', count(*)::text FROM host_migrations
UNION ALL SELECT 'newest save (UTC):', coalesce(to_char(to_timestamp(max(updated_at)/1000.0) AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI'),'none') FROM player_saves"
