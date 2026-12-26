#!/bin/sh
# usage: load-test/run.sh          150 people for one minute
#        PEOPLE=50 load-test/run.sh
# Starts the production setup on this computer with a database of its own, lets
# many people use it at the same time, and removes everything again.
set -eu
cd "$(dirname "$0")/.."
export DOMAIN=localhost OPERATOR_NAME="Load test" CONTACT_EMAIL=load@example.test
export POSTGRES_PASSWORD=load RABBITMQ_PASSWORD=load

compose() {
    # The project is named here too: a COMPOSE_PROJECT_NAME of the terminal has
    # priority over the name in the file, and "down" would delete that project.
    docker compose --project-name cubiland-load --file docker-compose.prod.yml \
        --file docker-compose.e2e.yml --file docker-compose.load.yml "$@"
}
remove() {
    compose down --volumes --remove-orphans > /dev/null 2>&1
}

trap remove EXIT
remove
compose build --quiet api nginx
compose up --quiet-pull --detach --wait api nginx > /dev/null
compose exec -T api alembic upgrade head > /dev/null 2>&1
compose exec -T api python scripts/import_courses.py
compose exec -T api python - < load-test/seed.py
compose run --rm --no-deps k6
