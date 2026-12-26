#!/bin/sh
# usage: server/update.sh VERSION      for example server/update.sh v1.1.0
# Installs a release on the server. Run it as the user cubiland. It saves the
# database first, and stops at the first step that fails.
set -eu

update() {
    cd "$(dirname "$0")/.."

    git fetch --quiet --tags origin
    git checkout --quiet "$1"
    docker compose build
    # Only the services whose profile is switched on in .env.
    if docker compose config --services | grep -qx backup; then
        docker compose run --rm backup backup.sh
    else
        echo "No backup is made, because backups are switched off." >&2
    fi
    docker compose run --rm api alembic upgrade head
    docker compose up --detach --wait --remove-orphans
    # Compose does not notice when only a mounted file of Nginx has changed.
    docker compose up --detach --wait --force-recreate --no-deps nginx
    # Last, so that new images are there before the lessons that show them.
    docker compose exec -T api python scripts/import_courses.py
    docker compose exec -T api python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready')"
    docker image prune --force > /dev/null

    echo "Cubiland $1 is running."
}

[ $# -eq 1 ] || {
    sed -n '2,4s/^# //p' "$0" >&2
    exit 2
}
# In a function, because the release can replace this file while it runs.
update "$1"
exit
