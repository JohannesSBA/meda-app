# Run Meda on your own machine

Everything you need to run Meda locally, from a fresh clone to paying for a ticket with Chapa's test mode.
Written for macOS (the owner's MacBook); Linux works the same with `apt` instead of `brew`.

Every key the app reads is listed in [`.env.example`](../.env.example) with where to get it. This guide
walks through them in the order you need them.

## 1. Tools

| Tool | Why | Install |
|---|---|---|
| Node.js 22+ and npm | Runs the app | `brew install node` |
| Docker Desktop | Local Postgres (step 3), Mailpit and the production image (step 12) | [docker.com](https://www.docker.com/products/docker-desktop/) |
| Mailpit | Catches every email the app sends locally | `docker compose up --detach mailpit`, or `brew install mailpit` |

```bash
git clone https://github.com/JohannesSBA/meda-app.git
cd meda-app
npm ci
cp .env.example .env
```

`.env` is ignored by git. Never commit it (AGENTS.md §12).

## 2. Sign-in

Accounts, passwords and sessions live in Meda's own database (`lib/auth`, [ADR 0002](adr/0002-own-sign-in.md)). The one
setting is a secret. Generate it and put it in `BETTER_AUTH_SECRET`; the app doesn't start without it:

```bash
openssl rand -base64 32
```

## 3. Database

Postgres runs in Docker, works offline and holds your own data.

```bash
npm run db:up        # starts postgres:17 on 127.0.0.1:5432 (set POSTGRES_PORT if 5432 is taken)
npm run db:migrate   # applies every migration in drizzle/
npm run db:seed      # fills it with made-up people, groups, events, bookings and payments
```

Keep the default `DATABASE_URL=postgresql://meda:meda@localhost:5432/meda_app`.
`npm run db:reset` wipes it and starts empty (run `db:migrate` and `db:seed` again afterwards).

**Test data.** The seeds (`lib/db/seeds/`) cover every table and every state: full, cancelled, paused and held
events, refunds, payouts under review, reports, and partners that are active, paused or waiting for an owner. Dates count from the moment you run them, so run `db:seed` again
when upcoming events have passed. It puts the seeded rows back to how they began and keeps what you made yourself,
except bookings and payments on a seeded event. It refuses any database that isn't on your machine. Set
`PICTURE_STORAGE=database` to see the seeded pictures. Sign in as any seeded person with the password
`meda-test-password`: `selam@example.com` hosts events, `tigist@example.com` owns a partner, `meron@example.com` owns one that is still being set up, `admin@example.com` is an
admin, and `lib/db/seeds/people.ts` lists the rest. The admin is also asked for a second step (MED-44): use the backup code `admin-local` or
`local-admin` (each works once per seed), or add the key `NVSWIYJNNRXWGYLMFV2GK43UFVSGC5DBFVZWKY3PNZSC243UMVYA` to an
authenticator app. The seeds need the same `BETTER_AUTH_SECRET` as the app for that.

### Migrations

`npm run db:migrate` applies whatever in `drizzle/` a database is missing and is safe to run again. Run it after every
pull. The production image applies them itself when it starts (step 12).

`drizzle/0000_start.sql` replaced all earlier migrations. A database that had every one of them carries on as it is. If yours
stopped earlier, `db:migrate` says so: run `npm run db:reset`, then `db:migrate` and `db:seed`.

`npm run db:studio` opens Drizzle Studio to look at the data.

## 4. Email: Mailpit

Locally, every email the app sends (booking confirmations, receipts, host messages, error alerts) goes to
Mailpit, never to a real inbox.

```bash
mailpit            # leave it running
open http://localhost:8025
```

Leave `EMAIL_PROVIDER` and `MAILPIT_URL` empty for the defaults. `EMAIL_PROVIDER=none` turns email off.

To see every email Meda sends without doing what sends it, run `npm run emails:preview`: it fills Mailpit with each one,
using made-up data. The logo in them shows while the app runs. It refuses to send anywhere but Mailpit.

In production (`APP_ENV=production`), email goes through Resend: create a key at [resend.com/api-keys](https://resend.com/api-keys) and set
`RESEND_API_KEY`. The default sender (`onboarding@resend.dev`) only delivers to the Resend account's own
address, so verify a domain and set `AUTH_EMAIL_FROM`, `APP_EMAIL_FROM` and `ERROR_ALERT_EMAIL_FROM` before real users.

## 5. Run it

```bash
npm run dev
open http://localhost:3000
```

Sign up with any address, open Mailpit, enter the 6-digit code from the email, and you land on the dashboard. Password
reset codes arrive in Mailpit too. Codes work for 5 minutes.

## 6. Chapa payments (test mode)

Free events work without Chapa. Paid events hold spots for 15 minutes while the guest pays.

1. Create an account at [dashboard.chapa.co](https://dashboard.chapa.co). New accounts start in **test mode**.
2. Dashboard → **Settings** → **API** → copy the **test secret key** (`CHASECK_TEST-…`) into `CHAPA_SECRET_KEY`.
   Never use the live key locally.
3. Dashboard → **Settings** → **Webhooks**: set a secret hash and put the same value in `CHAPA_WEBHOOK_SECRET`.
   The webhook URL is `<APP_URL>/api/payments/chapa/webhook`. Chapa can't reach `localhost`, so locally
   payments settle through the return page and the callback, which both verify with Chapa. The webhook matters
   in production (it settles payments even if the guest closes the tab).
4. Keep `APP_URL=http://localhost:3000` locally. In production set it to the real domain: it's used for Chapa's
   return and callback URLs and for links in emails.
5. Pay with Chapa's [test mobile numbers](https://developer.chapa.co/docs/testing-mobile): `0900123456`,
   `0900112233` or `0900881111` for telebirr, CBEBirr, Awash or Amole (OTP `12345` where asked); `0700123456`
   for M-Pesa. Any other number fails, which is handy for testing failures. Chapa's docs also list test cards.

Refunds aren't automated yet: when a paid booking is cancelled (by the guest or because the host cancelled the
event), the payment is marked `refund_due` and an alert email goes to `ERROR_ALERT_EMAIL_TO`. Refund it from the
Chapa dashboard.

## 7. Tickets and check-in

`TICKET_SIGNING_SECRET` signs ticket QR codes. Generate one with `openssl rand -base64 32`. It's optional
locally (it falls back to `BETTER_AUTH_SECRET`), but set its own value in production. Changing it makes
every existing ticket code invalid.

Camera scanning on the check-in screen works on any phone, but needs HTTPS or `localhost` (so not
`http://<your-ip>:3000` on an iPhone). Browsers with a built-in QR reader (`BarcodeDetector`, Chrome on
Android) use it; others, iPhones included, download the small jsQR reader.

Checking in without internet (MED-91) also needs HTTPS or `localhost`, and only works in a production
build: `npm run dev` doesn't register the service worker, which would hide your changes behind a kept
page. Try it with `npm run build && npm start`: open the check-in screen, wait for "Works without
internet", then switch the network off in the browser's developer tools and reload. To start over, clear
the site's data there.

### Ending unpaid holds

A paid booking holds its spots for 15 minutes. `GET /api/cron/end-lapsed-holds` marks lapsed holds as
ended and notifies each guest. It needs `Authorization: Bearer $CRON_SECRET` and is safe to run at any
time. Run it by hand locally:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/end-lapsed-holds
```

In production it runs on a schedule (see §11). Spots free up when the hold ends whether or not it runs;
the job only tidies the booking and tells the guest.

## 8. Maps

Locally, maps use OpenStreetMap's own tiles, with no key. Production uses **Geoapify** (issue #62), because
OpenStreetMap's servers aren't meant for apps at scale. Geoapify's free plan allows commercial use and gives
about 3,000 credits a day (a credit is 4 tiles, so roughly 12,000 tiles a day); paid plans start when Meda
outgrows that.

1. Sign up at https://myprojects.geoapify.com and create a project called Meda.
2. Copy its API key into `GEOAPIFY_API_KEY` in the production app's settings.
3. In the project's API key settings, restrict the key to Meda's domains. The key is public: every visitor's
   browser sends it with each tile request, so the restriction is what stops other sites from using up Meda's credits.
4. Restart the app. The map now credits "Powered by Geoapify", which Geoapify's terms require.

To use another tile server instead, set `MAP_TILE_URL` (it wins over the Geoapify key) and
`MAP_TILE_ATTRIBUTION`.

## 9. Pictures

Events and groups can have up to 6 pictures each (issue #78). Locally, set `PICTURE_STORAGE=database` in `.env`: pictures
go into the `stored_picture_files` table and are served from `/api/pictures/...`. E2E tests run that way.

Production must use an S3-compatible bucket that anyone can read. To try one locally, set `PICTURE_BUCKET`,
`PICTURE_S3_ENDPOINT`, `PICTURE_S3_ACCESS_KEY_ID` and `PICTURE_S3_SECRET_ACCESS_KEY` instead; they win over
`PICTURE_STORAGE`. Then restart `npm run dev`, open one of your events' **Manage event** page and add a picture.

Removing a picture deletes its file at once. Files left behind (a failed delete, or a deleted group) are
cleaned up by `/api/cron/sweep-pictures`, which `.github/workflows/sweep-pictures.yml` calls hourly with
`CRON_SECRET`.

Held host payouts (issue #82) are decided by `/api/cron/decide-payouts` (hourly, from
`.github/workflows/decide-payouts.yml`): due `MEDA_PAYOUT_DELAY_HOURS` after the event, or held for an admin
at `/admin/payouts` when few tickets were scanned. To try it locally, finish an event with a paid booking, then:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/decide-payouts
```

Partners' recurring events get their next dates from `/api/cron/extend-series` (daily, from
`.github/workflows/extend-series.yml`), so there are always 12 weeks of them. It answers how many it `added`, how
many are `waiting` for a new host's limits, and how many series `failed` (each is reported). To try it locally, turn
on "Recurring events" at `/admin/feature-flags`, add one, then:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/extend-series
```

Security records (MED-47) are deleted after 90 days by `/api/cron/delete-old-security-log`, which
`.github/workflows/delete-old-security-log.yml` calls daily. Admins see the last 7 days at `/admin/security`, and
`ERROR_ALERT_EMAIL_TO` gets an email when one limit refuses many tries within an hour (`lib/security-log/rules.ts`).

## 10. Tests

```bash
npm run lint
npm test                 # Vitest, uses PGlite (in-memory Postgres): no database needed
npm run db:up            # e2e needs local Postgres (it creates and migrates `meda_e2e`)
npx playwright install chromium   # once
npm run build            # e2e runs against the production build
npm run test:e2e         # starts that build on its own port; Chapa and the mailbox are faked
```

## 11. Production settings (when you deploy)

The full, ordered list is in [deploy-checklist.md](deploy-checklist.md). In short:

Set these in the app's settings on the host. The image sets `APP_ENV=production` itself:
`DATABASE_URL`, `BETTER_AUTH_SECRET` (a new value), `RESEND_API_KEY`, the three `*_EMAIL_FROM` senders, `APP_URL`,
`DATABASE_POOL_SIZE` (optional: how many database connections one copy opens, default 3),
`CHAPA_SECRET_KEY` (live key only when you go live), `CHAPA_WEBHOOK_SECRET`, `TICKET_SIGNING_SECRET`, `CRON_SECRET`,
and the picture storage settings (§9).
The workflow `.github/workflows/end-lapsed-holds.yml` calls `<APP_URL>/api/cron/end-lapsed-holds` every 5 minutes
(§7). Add the repository secrets `APP_URL` (production address) and `CRON_SECRET` (same value as in the app's settings) under
GitHub → Settings → Secrets and variables → Actions; until both exist each run skips.

## 12. The production image

What goes live is one Docker image (`Dockerfile`). To run it on your machine with its own Postgres and Mailpit:

```bash
npm run docker:up     # builds the image and starts app, postgres and mailpit
npm run db:seed       # optional: test data
open http://localhost:3000
```

It reads the same `.env` as `npm run dev`, with the database, Mailpit and picture storage pointed at the containers.
Set `APP_PORT`, `POSTGRES_PORT` or `MAILPIT_PORT` if 3000, 5432 or 8025 is taken, for example by `npm run dev` or
your own Mailpit. `npm run db:down` stops everything. For daily work use `npm run dev`: the image has no live reload.

The container applies new migrations before the server starts. If one fails, the server doesn't start, so a deploy
keeps the old version running. While a deploy switches over, the old version runs against the new tables, so
migrations only add: a column that is no longer needed is marked obsolete and stays (`docs/releasing.md`).

`npm run docker:check` checks a built image: a first start on an empty database, two starting at once, unusable
settings, and a broken migration. To run the browser tests against the image instead of `npm run build` (Linux only, it uses the host's network):

```bash
docker build --tag meda-app .   # --build-arg APP_COMMIT=$(git rev-parse HEAD) names the commit in the start email
npm run db:up
E2E_IMAGE=meda-app npm run test:e2e
```

## Troubleshooting

| You see | Fix |
|---|---|
| `connect ECONNREFUSED 127.0.0.1:5432` | `npm run db:up` |
| `relation "payments" does not exist` (or any table) | `npm run db:migrate` |
| "BETTER_AUTH_SECRET is not set" | Step 2, then restart |
| "Too many tries" when signing in | Wait as long as it says, or empty the `limit_counts` table |
| "Payments are off" on a paid event | Set `CHAPA_SECRET_KEY` and restart `npm run dev` |
| No emails in Mailpit | Is `mailpit` running? Is `EMAIL_PROVIDER` empty or `mailpit`? |

## Admin and feature flags locally

Sign in as `admin@example.com` from the test data, or make your own account an admin with
`npm run admin -- grant <email>`. The admin pages first ask you to add Meda to an authenticator app
on your phone. A reseed forgets it, so delete the old entry in the app and scan again. Lost the app?
`npm run admin -- reset-second-step <email>`. Payments start off: turn on **Chapa payments** at
`/admin/feature-flags` to try paid events. The public side (home page, browsing, open sign-up) starts off
too: turn on **Public marketplace** there. The test data turns both on.
