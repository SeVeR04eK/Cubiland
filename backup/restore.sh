#!/bin/sh
# usage: restore.sh                      lists the backups
#        restore.sh BACKUP DATABASE      restores one into a new database
# The private key is read from the standard input. Nothing is overwritten: the
# database must not exist yet.
set -euo pipefail

: "${BACKUP_S3_BUCKET:?}"
if [ $# -ne 2 ]; then
    rclone lsf --recursive --files-only "storage:$BACKUP_S3_BUCKET" | sort
    exit 0
fi

directory=$(mktemp -d)
trap 'rm -rf "$directory"' EXIT

rclone copyto "storage:$BACKUP_S3_BUCKET/$1" "$directory/encrypted"
age --decrypt --identity - --output "$directory/dump" "$directory/encrypted"
createdb "$2"
pg_restore --exit-on-error --no-owner --dbname="$2" "$directory/dump"
echo "Restored $1 into the database $2."
