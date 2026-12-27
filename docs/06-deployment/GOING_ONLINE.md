# Going Online

What has to be done once before the first visitor, in this order. The code, the
scripts and the guide are ready; the accounts, the money and the decisions are
yours. [DEPLOYMENT.md](DEPLOYMENT.md) has the commands.

## 1. Decide

- [ ] The domain, for example `cubiland.example`.
- [ ] Who is named as responsible on the page about privacy (`OPERATOR_NAME`), and
      the email address for questions (`CONTACT_EMAIL`). Some countries also ask for
      a postal address or an imprint.
- [ ] From which age people may have an account. In the EU, children need the
      consent of their parents up to an age between 13 and 16, which depends on the
      country. In the USA, COPPA applies below 13. Cubiland does not ask for the age
      at the moment.
- [ ] Who reads the reports about public profiles (`/admin/reports`), and how often.
      Nobody is told when a new one arrives. Read the community rules at `/rules`, too.
- [ ] Whether to begin with [Premium](DEPLOYMENT.md#premium). It can wait: while it is
      switched off, everything is free.
- [ ] Whether users can [sign in with Google](DEPLOYMENT.md#signing-in-with-google), too.
      It can wait as well.
- [ ] Whether users can [connect timers and cubes](DEPLOYMENT.md#timers-and-cubes-with-bluetooth)
      with Bluetooth. Try it with your own first.
- [ ] Read `/privacy` and have it checked. It describes what the software does. It
      cannot know your contracts, for example where your server is.

## 2. Get the Accounts

| For | What to look for | Needed |
|---|---|---|
| Domain | Any registrar | Yes |
| Server | Ubuntu 24.04, 2 processors, 4 GB of memory, 40 GB of disk, in the region of your visitors | Yes |
| Emails | [Resend](https://resend.com) | Yes |
| Backups | S3-compatible storage of another company than the server | Yes |
| Pictures | A second bucket in S3-compatible storage; any provider | Only for profile pictures and for pictures that you upload for lessons |
| Payments | [Stripe](https://stripe.com) | Only for Premium |
| Sign-in with Google | [Google Cloud](https://console.cloud.google.com) | Only for the button "Continue with Google" |
| Uptime and heartbeats | [UptimeRobot](https://uptimerobot.com), [Healthchecks](https://healthchecks.io) | Recommended |
| Errors | [Sentry](https://sentry.io) | Recommended |

Protect every one of them with a second factor, above all the registrar and the
server. Conclude a data processing agreement with each company that gets personal
data; most offer it in their settings.

## 3. Prepare

- [ ] Add your SSH key when you create the server, then run
      [`server/setup.sh`](../../server/setup.sh) on it.
- [ ] Point the `A` record of the domain to the server. Add no `AAAA` record.
- [ ] Verify the domain at Resend. It shows the DNS records for SPF and DKIM. Add a
      DMARC record too, at first `v=DMARC1; p=none`.
- [ ] Look up how many emails a day your plan at Resend allows. Every user who turns
      on lesson reminders gets up to one a day.
- [ ] Create the bucket for the backups, and keys that reach only this bucket.
- [ ] Create the pair of keys for the backups on your computer, and put the private
      one into your password manager.

## 4. Release

- [ ] Merge `develop` into `main` with a pull request.
- [ ] Tag the merge, for example `git tag v1.0.0 && git push origin v1.0.0`.

## 5. Install

- [ ] Follow the [first installation](DEPLOYMENT.md#first-installation).
- [ ] Put a copy of `.env` into your password manager.
- [ ] Set up the [monitoring](DEPLOYMENT.md#monitoring), and stop the worker for
      15 minutes to see the alarm arrive: `docker compose stop celery_worker`,
      and then `docker compose start celery_worker`.
- [ ] [Restore](DEPLOYMENT.md#backups) the first backup into a new database.
- [ ] Set an alarm for the disk at the provider of the server.

## 6. Try It

- [ ] Create an account, confirm the email, and sign in, on a computer and on a phone.
- [ ] Finish a lesson, solve with the timer, and open the statistics.
- [ ] Reset the password. The email should not be in the spam folder.
- [ ] Download your data, and delete the account.
- [ ] Check the headers at [Mozilla Observatory](https://developer.mozilla.org/en-US/observatory)
      and HTTPS at [SSL Labs](https://www.ssllabs.com/ssltest/).
- [ ] Run the [load test](../../load-test/README.md) on the server before it has
      visitors: `docker compose down` first, because both need the same network,
      and `docker compose up -d --wait` when it is over.

## 7. Tell the World

- [ ] Submit the [sitemap](DEPLOYMENT.md#search-engines-and-link-previews).
- [ ] Look at the visitors after a week:
      `docker compose exec api python scripts/show_visits.py 7`.

## Afterwards

- Every month: restore a backup, and look at the free space of the disk.
- For every release: tag it, and run `server/update.sh` with the tag.
- Twice a year: update the versions in `docker-compose.prod.yml` and the two
  Dockerfiles. PostgreSQL 16 gets fixes until November 2028.
