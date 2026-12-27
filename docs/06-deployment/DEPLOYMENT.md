# Deployment

How to run Cubiland in production on one server. The checklist for the first time is
[GOING_ONLINE.md](GOING_ONLINE.md). What the setup consists of and
why is described in
[INFRASTRUCTURE_AND_DEVOPS.md](../04-architecture/INFRASTRUCTURE_AND_DEVOPS.md).

Production uses `docker-compose.prod.yml`. Only Nginx is reachable from outside,
on ports 80 and 443. It serves the frontend, passes `/api/` on to the API, and
uses a certificate that Certbot renews.

## What You Need

- A server with Ubuntu 24.04. `server/setup.sh` installs Docker on it, creates the
  user `cubiland`, and closes everything except SSH with a key and the site:
  `scp server/setup.sh root@SERVER: && ssh root@SERVER sh setup.sh`. All containers
  together use about 600 MB of memory when idle; building the images needs more.
- A domain with an `A` record that points to the server. Do not add an `AAAA`
  record: Docker passes IPv6 visitors on with its own address, and they would all
  share one rate limit.
- An account at [Resend](https://resend.com) with a verified domain for emails.
- A bucket in S3-compatible object storage of another provider or place than the
  server, for the backups, and keys that can reach only this bucket.
- Optional: a second, private bucket for the pictures that people upload, with keys
  of its own. Without it, nobody can upload a picture, and everything else works.

## First Installation

Sign in as the user `cubiland`, get the release, and create its settings:

``` bash
git clone --branch v1.0.0 https://github.com/SeVeR04eK/Cubiland.git cubiland
cd cubiland
cp .env.production.example .env
chmod 600 .env
```

The backups are encrypted with a pair of keys. Create it on your own computer
and keep the private key in a password manager: nobody can read a backup without
it, and it must never be on the server.

``` bash
docker build --tag cubiland-backup ./backup
docker run --rm cubiland-backup age-keygen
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

Register on the site, and make this account an administrator. It finds the admin
panel in its account menu then. `--remove` takes the role away again:

``` bash
docker compose exec api python scripts/set_admin.py you@example.com
```

Make the first backup now instead of finding out at night that it fails:

``` bash
docker compose exec backup backup.sh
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

## Search Engines and Link Previews

The pages for visitors are listed in `https://cubiland.example/sitemap.xml`. Add
the domain in [Google Search Console](https://search.google.com/search-console)
and in [Bing Webmaster Tools](https://www.bing.com/webmasters), and submit that
address there once. Both also show which searches lead to the site.

Send yourself the address of the site and of an algorithm in a messenger to see
their previews. Messengers keep a preview for days, so a change shows up later.

## Update

``` bash
server/update.sh v1.1.0
```

It gets the release with this tag, builds the images, makes a backup, changes the
database, replaces the containers, and imports the lessons. The site is away for a
few seconds while they are replaced. The script stops at the first step that
fails. Until the containers are replaced, the old release goes on running. If the
release needs a new setting, the script stops at once and names it: add it to `.env`,
and run the same command again.

After a change only in `.env`, run `docker compose up -d --build --wait`.

## Go Back to an Earlier Release

``` bash
git checkout v1.0.0
docker compose up -d --build --wait
```

This leaves the database and the lessons as they are. Images of lessons that came
with the newer release are missing until the next update. It works as long as the
newer migrations only added something. Otherwise restore the backup from before the
update.

## Backups

The container `backup` saves the database every night at 03:30 UTC: it makes a
dump, checks that it can be read, encrypts it, and uploads it. The daily backups
of the last 7 days and those of the last 4 Sundays are kept. Old ones are deleted
only after a new one has arrived.

List the backups, and restore one into a new database. The second command waits
for the private key: paste the line that starts with `AGE-SECRET-KEY-`, press
Enter, and then Ctrl+D.

``` bash
docker compose run --rm backup restore.sh
docker compose run --rm backup restore.sh daily/cubiland-2027-01-31T033000Z.dump.age cubiland_restored
```

Do this once a month, and compare a few numbers with the live database, such as
the count of `solving_solves`. A backup that nobody has restored is not verified.
Delete the test database afterwards:

``` bash
docker compose exec db dropdb -U cubiland cubiland_restored
```

After a loss, put the restored database in the place of the live one:

``` bash
docker compose stop api celery_worker celery_beat backup
docker compose exec db psql -U cubiland -d postgres \
  -c 'ALTER DATABASE cubiland RENAME TO cubiland_broken' \
  -c 'ALTER DATABASE cubiland_restored RENAME TO cubiland'
docker compose up -d --wait
```

On a new server, follow the first installation up to the certificate, start the
database with `docker compose up -d --wait db`, and restore the backup as
`cubiland_restored` before the last commands above. The settings in `.env` are
not part of a backup: keep a copy of them in the password manager. With another
`JWT_SECRET_KEY`, everybody has to sign in again.

The pictures that people upload are not in the backup. A profile whose picture is
missing after a restore shows the cube face that is made from the name.

## Monitoring

Four things together show when something is wrong. All of them have a free plan
that is enough for one site.

| What | Notices | Set up |
|---|---|---|
| Uptime monitor, such as [UptimeRobot](https://uptimerobot.com) | The site, the API, PostgreSQL, Redis or RabbitMQ is down; the certificate expires | Let it open `https://cubiland.example/health/ready` every five minutes. The answer is 200, or 503 when a dependency is down |
| Heartbeat, such as [Healthchecks](https://healthchecks.io) | The Celery worker or Beat is down, so that no reset email is sent | Create a check with a period of 5 and a grace time of 10 minutes, and put its address into `HEARTBEAT_URL` |
| Heartbeat of the backup | Last night's backup failed | Create a check with a period of 1 day and a grace time of 2 hours, and put its address into `BACKUP_PING_URL` |
| [Sentry](https://sentry.io) | Errors in the API, in background tasks and in the browser of a user | Create a project for FastAPI, and put its DSN into `SENTRY_DSN` |

A full disk stops everything at once. Let the provider of the server send an
alarm at 80 %, or look with `df -h` and `docker system df` after every update.

## Chat

The rooms at `/community/chat` are switched off until someone looks after them. To
open them:

1. Decide who reads the reports, and how often. They are in the admin panel under
   Reports, and nobody gets a message about a new one.
2. Read the community rules at `/rules`, and change what does not suit you in
   `frontend/src/app/pages/RulesPage.tsx`.
3. Set `CHAT_ENABLED=true` in `.env`, and start the API again with
   `docker compose up -d api`.

With `false`, the rooms close at once, and the rules and the privacy page no longer
mention them. The messages stay stored until they are 90 days old. If the chat is not
to come back, delete them together with the reports about them:

``` bash
docker compose exec db psql -U cubiland \
  -c "DELETE FROM community_messages" \
  -c "DELETE FROM community_reports WHERE message_id IS NOT NULL"
```

## Premium

Premium is switched off, and everything is free. Users pay on the pages of
[Stripe](https://stripe.com), which needs an account with your business and your bank.

### Decide

- The prices. The design has 4.99 € a month and 49.90 € a year.
- The courses. Full CFOP and Advanced F2L need Premium once it is on; the admin panel
  changes that for each course. If one of them was changed in the panel before its file
  said so, the import has left it alone: look at both there after switching Premium on.
- The terms: who sells, how to cancel, and when somebody gets money back. In the EU,
  consumers can usually withdraw from a contract within 14 days. Have them checked, put
  them on a page, and link to it in Stripe's settings for Checkout.
- The taxes. Selling to consumers in other countries can mean paying VAT there. Stripe
  Tax can calculate it, but `StripePayments` does not ask for that yet.

### Set Up Stripe

Do all of this in the test mode first. It has keys, prices and messages of its own, and
takes the card `4242 4242 4242 4242`.

1. Create one product, "Cubiland Premium", with two recurring prices: one for each month
   and one for each year.
2. Save the settings of the customer portal. Let customers cancel at the end of the paid
   time, change how they pay, and see their invoices. Without saved settings, nobody can
   open it.
3. Limit customers to one subscription in the settings for Checkout.
4. Choose in the settings for failed payments that a subscription is cancelled when all
   attempts have failed. Until then, the user keeps Premium.
5. Create a restricted key that may write customers, Checkout sessions and sessions of
   the customer portal, and read prices and subscriptions.
6. Add a webhook endpoint for `https://<your domain>/api/v1/webhooks/stripe` with the
   events `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted` and `customer.deleted`.

### Switch It On

Put these into `.env`, and start the API again with `docker compose up -d api`:

| Setting | Value |
|---|---|
| `PREMIUM_ENABLED` | `true` |
| `STRIPE_SECRET_KEY` | The restricted key, `rk_live_…` |
| `STRIPE_WEBHOOK_SECRET` | The signing secret of the webhook endpoint, `whsec_…` |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY` | The IDs of the two prices, `price_…` |

Then buy Premium yourself, cancel it on the account page, and give yourself the money
back in Stripe. The page about privacy says what Stripe gets as soon as Premium is on.

A changed price needs a new price in Stripe and its ID in `.env`. Running subscriptions
keep the old one.

### Switch It Off

End the subscriptions in Stripe first, because switching it off does not: people would
pay for what is free then. Keep the four `STRIPE_*` settings, so that the messages still
arrive and accounts can be deleted.

### Try It on Your Computer

The [Stripe CLI](https://docs.stripe.com/stripe-cli) brings the messages of the test mode
to your computer. It prints the value for `STRIPE_WEBHOOK_SECRET`:

``` bash
stripe listen --forward-to localhost:8000/api/v1/webhooks/stripe
```

## Signing In with Google

The button "Continue with Google" appears once Cubiland has a client at Google. Google
takes no money for it.

### Set Up Google

1. Create a project in the [Google Cloud console](https://console.cloud.google.com), or
   take one that you have.
2. Fill in the page [Branding](https://console.cloud.google.com/auth/branding): the name
   "Cubiland", an email address for questions, the address of the website and that of its
   page about privacy, `https://<your domain>/privacy`. Add your domain to the authorized
   domains. A logo has to be checked by Google first, which can take days, so you can
   leave it out at the beginning.
3. Choose "External" on the page [Audience](https://console.cloud.google.com/auth/audience)
   and publish the app. Until then, only the test users that you name there can sign in.
   Cubiland asks only for the email address, for which Google needs no check.
4. Create a client of the type "Web application" on the page
   [Clients](https://console.cloud.google.com/auth/clients). Add exactly this address to
   the authorized redirect URIs:
   `https://<your domain>/api/v1/auth/google/callback`
5. Copy the client ID and the client secret. Google shows the secret only once.

### Switch It On

Put these into `.env`, and start the API again with `docker compose up -d api`:

| Setting | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | The client ID, `….apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | The client secret, `GOCSPX-…` |

Then try it yourself: create an account with Google and delete it again. After that,
connect the same Google account with an account that has a password. If Google says
`redirect_uri_mismatch`, the address in step 4 is not the one of `FRONTEND_URL`.

### Switch It Off

Empty both settings and start the API again in the same way. Users who have never
chosen a password then need "Forgot password?", which sends them a link to choose one.
Tell them before.

### Try It on Your Computer

Create a second client with `http://localhost:3000/api/v1/auth/google/callback` as its
address. A client can have several addresses, but the secret of the website should not be
on your computer.

## Timers and Cubes with Bluetooth

Users can connect a GAN timer or a smart cube with the timer at `/timer`. This was
built with a stand-in for both and never with a real one, so it is switched off until
you have tried it.

You need Chrome or Edge on a computer or on Android; Safari and Firefox cannot do it.
These devices are known to the library that Cubiland uses:

- **Timers:** GAN Smart Timer, GAN Halo
- **Cubes:** GAN 356 i 3, 356 i Carry and Carry S, Mini ui, 12 ui and 14 ui, Monster Go
  3Ai, MoYu AI 2023

1. Set `BLUETOOTH_ENABLED=true` in the `.env` on your computer, and start the API again
   with `docker compose up -d api`. Browsers allow Bluetooth on `localhost` and with
   HTTPS, but not at an address such as `http://192.168.0.10`.
2. Open the timer, choose "Connect" and connect your timer. Compare a few times with
   those on its display, once with inspection and once without.
3. Connect your cube. For most cubes, you have to type their Bluetooth address once. The
   page explains where to find it.
4. Follow a scramble, make a wrong turn on purpose, and solve the cube. The page of the
   solve in the history has the steps, if they are switched on, and the solution.
5. Switch the device off while it is connected. A message says so, and the spacebar works
   again.
6. Set `BLUETOOTH_ENABLED=true` on the server.

With `false`, nobody can connect a device any more. Solves stay as they are.

## Visitors

``` bash
docker compose exec api python scripts/show_visits.py 7
```

This shows how many people came on each of the last 7 days, which pages they
opened most, and which sites led them here. The admin panel shows the same under
Visits. How they are counted is described in
[INFRASTRUCTURE_AND_DEVOPS.md](../04-architecture/INFRASTRUCTURE_AND_DEVOPS.md#124-visitors).

## Commands

| Task | Command |
|---|---|
| Follow the logs | `docker compose logs --follow api` |
| Open the database | `docker compose exec db psql -U cubiland` |
| Send waiting emails now | `docker compose exec api python scripts/retry_email_outbox.py` |
| Renew the certificate now | `docker compose exec certbot certbot renew --webroot --webroot-path /var/www/certbot` |
| Use a renewed certificate now | `docker compose exec nginx nginx -s reload` |

`docker compose down --volumes` deletes the database. Leave out `--volumes`.
