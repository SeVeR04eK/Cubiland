# Load Test

Shows how many people can use Cubiland at the same time.

``` bash
load-test/run.sh              # 150 people for one minute
PEOPLE=50 load-test/run.sh
```

It needs Docker and, on Windows, Git Bash. It starts the production setup on this
computer with a database of its own, fills it with 150 accounts that have 3,650
solves each, and removes everything afterwards. It takes about three minutes. The
browser tests use the same network, so do not run both at the same time.

## What the People Do

`people.js` runs in [k6](https://grafana.com/docs/k6). Everybody waits 2 to 6
seconds between two clicks and has an address of their own, so the rate limits are
the same as in production.

- Two of three look around without an account: start page, courses, one course.
- The others sign in, open the overview, solve three times with the timer, and open
  the statistics.

The requests are those of the pages. Change them here when a page asks for
something else.

## What Has to Be True

| What | Limit |
|---|---|
| Answers without an error | 99 % |
| Pages (HTML), 95 % of them | 100 ms |
| Answers of the API, 95 % of them | 300 ms |
| Signing in, 95 % of the times | 1 s |

The command fails when one of these is not reached.

## Results

On 2026-12-26, on a computer with 12 processors, all containers and k6 together:

| Setup | People | Requests per second | API, median | API, 95 % |
|---|---|---|---|---|
| One API process, JIT of PostgreSQL on | 150 | 88 | 145 ms | 899 ms |
| Two API processes, JIT off (production) | 150 | 96 | 24 ms | 172 ms |
| Two API processes, JIT off (production) | 400 | 167 | 587 ms | 3.4 s |

- The API needs the processor and not the database: two processes are full at about
  165 requests per second. Nginx and the pages are never the limit.
- With 400 people everything is slow, but every request is still answered.
- When the site gets slow, raise `API_PROCESSES` first, up to the number of
  processors of the server.

A server has slower processors than this computer. Run the test there once before
many people are expected, for example before a competition.
