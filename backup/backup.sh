#!/bin/sh
# Saves the database, encrypted, to object storage and deletes old backups.
# It stops at the first error, so old backups go only when a new one is there.
set -euo pipefail

: "${BACKUP_PUBLIC_KEY:?}" "${BACKUP_S3_BUCKET:?}"

directory=$(mktemp -d)
trap 'rm -rf "$directory"' EXIT
name="cubiland-$(date -u +%Y-%m-%dT%H%M%SZ).dump.age"

pg_dump --format=custom --no-owner --file="$directory/dump"
# A file that pg_restore cannot read is no backup.
pg_restore --list "$directory/dump" > /dev/null
# The server can encrypt, but only the owner of the private key can decrypt.
age --encrypt --recipient "$BACKUP_PUBLIC_KEY" --output "$directory/$name" "$directory/dump"

rclone copyto "$directory/$name" "storage:$BACKUP_S3_BUCKET/daily/$name"
if [ "$(date -u +%u)" = 7 ]; then
    rclone copyto "$directory/$name" "storage:$BACKUP_S3_BUCKET/weekly/$name"
fi

rclone delete --min-age 7d "storage:$BACKUP_S3_BUCKET/daily"
rclone delete --min-age 28d "storage:$BACKUP_S3_BUCKET/weekly"

echo "Saved $name ($(wc -c < "$directory/$name") bytes)."
if [ -n "${BACKUP_PING_URL:-}" ]; then
    wget -q -O /dev/null "$BACKUP_PING_URL" || echo "The backup is saved, but the ping failed." >&2
fi
