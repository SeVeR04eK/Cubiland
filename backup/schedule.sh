#!/bin/sh
# Makes a backup every night at 03:30 UTC.
set -eu

trap 'exit 0' TERM INT
while :; do
    now=$(date +%s)
    next=$((now / 86400 * 86400 + 12600))
    [ "$next" -gt "$now" ] || next=$((next + 86400))
    sleep $((next - now)) &
    wait $!
    backup.sh || echo "BACKUP FAILED. The earlier backups are kept." >&2
done
