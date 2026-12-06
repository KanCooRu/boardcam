#!/usr/bin/env bash
# Nightly database dump (server guide, section 7). Run by cron as the app account on ONE server:
#   0 19 * * *  /home/app/game/server/scripts/backup-db.sh >> /home/app/backup.log 2>&1     (19:00 UTC = 04:00 KST)
# Needs in server/.env: DATABASE_URL and where the dump goes:
#   S3_BUCKET (+ AWS_REGION)   upload to S3, encrypted at rest by S3. The AWS CLI must be signed in as a user
#                              that may only write to that bucket and publish to the SNS topic.
#   BACKUP_DIR                 or/and keep it in this folder on the server (files older than BACKUP_KEEP_DAYS,
#                              default 14, are removed).
# Optional: BACKUP_PASSPHRASE_FILE, a file holding a long passphrase. The dump is then encrypted before it
# leaves this server (restore-db.sh needs the same file; keep a copy of it somewhere else).
# The dump holds every player's save and chat: it is never left readable by other accounts.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
: "${DATABASE_URL:?DATABASE_URL is not set}"
[ -n "${S3_BUCKET:-}" ] || [ -n "${BACKUP_DIR:-}" ] || { echo "Set S3_BUCKET or BACKUP_DIR in .env"; exit 1; }
STAMP="$(date -u +%Y%m%d-%H%M)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/game-backup.XXXXXXXX")"
NAME="game-$STAMP.sql.gz"
notify() { [ -n "${SNS_TOPIC_ARN:-}" ] && aws sns publish --region "${AWS_REGION:-ap-northeast-2}" --topic-arn "$SNS_TOPIC_ARN" --subject "$1" --message "$2" >/dev/null || true; }
trap 'rm -rf "$WORK"' EXIT
trap 'notify "[game] DB backup FAILED" "Backup failed at $STAMP on $(hostname). See backup.log."' ERR
# pg_dump runs from the PostgreSQL image, so nothing has to be installed on the server.
# The address inside the compose network ("postgres") also works because the container joins that network when it exists.
# The address (it holds the password) is handed over in the environment, not on a command line others can list.
NETWORK="$(docker network ls --format '{{.Name}}' | grep -x nebula_default || true)"
export PGURL="$DATABASE_URL"
docker run --rm ${NETWORK:+--network "$NETWORK"} -e PGURL postgres:16 sh -c 'pg_dump --no-owner --no-privileges "$PGURL"' | gzip -9 > "$WORK/$NAME"
SIZE="$(stat -c %s "$WORK/$NAME")"
[ "$SIZE" -gt 1000 ] || { echo "dump is suspiciously small ($SIZE bytes)"; false; }
# A dump that cannot be read back is not a backup.
gzip -t "$WORK/$NAME"
zcat "$WORK/$NAME" | tail -n 5 | grep -q "PostgreSQL database dump complete" || { echo "dump is not complete"; false; }
if [ -n "${BACKUP_PASSPHRASE_FILE:-}" ]; then
  [ -s "$BACKUP_PASSPHRASE_FILE" ] || { echo "BACKUP_PASSPHRASE_FILE is empty or missing"; false; }
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$WORK/$NAME" -out "$WORK/$NAME.enc"
  rm -f "$WORK/$NAME"; NAME="$NAME.enc"
fi
if [ -n "${BACKUP_DIR:-}" ]; then
  mkdir -p "$BACKUP_DIR"; chmod 700 "$BACKUP_DIR"
  cp "$WORK/$NAME" "$BACKUP_DIR/$NAME"
  find "$BACKUP_DIR" -maxdepth 1 -name 'game-*.sql.gz*' -mtime "+${BACKUP_KEEP_DAYS:-14}" -delete
fi
if [ -n "${S3_BUCKET:-}" ]; then
  aws s3 cp "$WORK/$NAME" "s3://$S3_BUCKET/db/$NAME" --storage-class STANDARD_IA --sse AES256 --only-show-errors --region "${AWS_REGION:-ap-northeast-2}"
fi
echo "Backup OK: $NAME ($SIZE bytes)"
notify "[game] DB backup OK" "Backup OK: $NAME ($SIZE bytes)"
