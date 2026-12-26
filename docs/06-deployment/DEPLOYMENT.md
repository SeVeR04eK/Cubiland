# Deployment

How to run Cubiland in production on one server. What the setup consists of and
why is described in
[INFRASTRUCTURE_AND_DEVOPS.md](../04-architecture/INFRASTRUCTURE_AND_DEVOPS.md).

Production uses `docker-compose.prod.yml`. Only Nginx is reachable from outside,
on ports 80 and 443. It serves the frontend, passes `/api/` on to the API, and
uses a certificate that Certbot renews.

## What You Need

- A server with Ubuntu 24.04, Docker Engine and Docker Compose V2. All containers
  together use about 600 MB of memory when idle; building the images needs more.
- A domain with an `A` record that points to the server. Do not add an `AAAA`
  record: Docker passes IPv6 visitors on with its own address, and they would all
  share one rate limit.
- An account at [Resend](https://resend.com) with a verified domain for emails.

## First Installation

Get the release and create its settings:

``` bash
git clone --branch main https://github.com/SeVeR04eK/Cubiland.git cubiland
cd cubiland
cp .env.production.example .env
chmod 600 .env
```

Fill in `.env`. Its comments explain each value. It also sets `COMPOSE_FILE`, so
that every `docker compose` command below uses the production file.

Build the images, and request the first certificate while port 80 is still free.
Replace the domain:

``` bash
docker compose build
docker compose run --rm --no-deps -p 80:80 --entrypoint certbot certbot \
  certonly --standalone --non-interactive --agree-tos \
  --domain cubiland.example \
  --deploy-hook "chown -R 101:101 /etc/letsencrypt/live /etc/letsencrypt/archive"
```

Nginx does not run as root. The deploy hook gives it the certificate, now and
after every renewal. Let's Encrypt does not write any more when a certificate is
about to expire, so an email address would be of no use. `docker compose logs
certbot` shows whether the renewal works.

Create the tables, start everything and import the lessons:

``` bash
docker compose run --rm api alembic upgrade head
docker compose up -d --wait
docker compose exec api python scripts/import_courses.py
```

## Check

``` bash
docker compose ps
docker compose exec api python -c "import urllib.request as r; print(r.urlopen('http://127.0.0.1:8000/health/ready').read().decode())"
docker compose logs --tail 50 api celery_worker nginx
```

Every container has to be up, and those with a health check healthy. Then open
the site, create an account, and confirm it with the link in the email. The email
shows that RabbitMQ, both Celery containers and Resend work.

## Update

``` bash
git fetch && git checkout main && git pull --ff-only
docker compose build
docker compose run --rm api alembic upgrade head
docker compose up -d --wait
docker compose exec api python scripts/import_courses.py
docker image prune --force
```

Back up the database first when a release changes existing data. The lessons come
last, so that new images are served before the lessons that use them.

Containers whose files are mounted, such as Nginx with its configuration, do not
notice a change by themselves. After a change in `nginx/`, run
`docker compose up -d --force-recreate nginx`.

## Go Back to an Earlier Release

Check out the commit of that release and run the update without its first line,
without the migrations and without the import: an older import would restore old
lessons. Images of lessons that came with the newer release are missing until the
next update. This works as long as the newer migrations only added something.
Otherwise restore the backup from before the update.

## Commands

| Task | Command |
|---|---|
| Follow the logs | `docker compose logs --follow api` |
| Open the database | `docker compose exec db psql -U cubiland` |
| Send waiting emails now | `docker compose exec api python scripts/retry_email_outbox.py` |
| Renew the certificate now | `docker compose exec certbot certbot renew --webroot --webroot-path /var/www/certbot` |
| Use a renewed certificate now | `docker compose exec nginx nginx -s reload` |

`docker compose down --volumes` deletes the database. Leave out `--volumes`.
