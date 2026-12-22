# Run Meda on your own machine

Everything you need to run Meda locally, from a fresh clone to paying for a ticket with Chapa's test mode.
Written for macOS (the owner's MacBook); Linux works the same with `apt` instead of `brew`.

Every key the app reads is listed in [`.env.example`](../.env.example) with where to get it. This guide
walks through them in the order you need them.

## 1. Tools

| Tool | Why | Install |
|---|---|---|
| Node.js 22+ and npm | Runs the app | `brew install node` |
| Docker Desktop | Local Postgres (step 3), Mailpit and the production image (step 13) | [docker.com](https://www.docker.com/products/docker-desktop/) |
| Mailpit | Catches every email the app sends locally | `docker compose up --detach mailpit`, or `brew install mailpit` |
| cloudflared | Optional: sign-up codes in Mailpit (step 6) | `brew install cloudflared` |

```bash
git clone https://github.com/JohannesSBA/meda-app.git
cd meda-app
npm ci
cp .env.example .env
```

`.env` is ignored by git. Never commit it (AGENTS.md §12).

## 2. Neon Auth (sign-in)

Sign-in always uses Neon Auth, even with a local database, because Neon Auth can't run in Docker.
Locally you use the Neon **dev** branch; **main** is production and refuses sign-ins from localhost.

1. Neon Console → project **meda** → branch **dev** → **Auth** → **Settings**. Copy the auth URL (it ends in
   `/meda_app/auth`) into `NEON_AUTH_BASE_URL`.
2. Generate a cookie secret and put it in `NEON_AUTH_COOKIE_SECRET`:
   ```bash
   openssl rand -base64 32
   ```
3. Account deletion needs the Neon management API (Neon Auth won't let people delete themselves):
   Neon Console → **Organization settings** → **API keys** → create a **project-scoped** key for project
   **meda**. Put it in `NEON_API_KEY`. `NEON_PROJECT_ID` and `NEON_BRANCH_ID` are already filled in for dev.

## 3. Database

Pick one. Both use the same migrations.

**A. Local Postgres in Docker (works offline, your own data)**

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
`PICTURE_STORAGE=database` to see the seeded pictures. You can't sign in as a seeded person yet: accounts still live
in Neon Auth until MED-23.

**B. Neon dev branch (shared with your Neon Auth users)**

Neon Console → project **meda** → branch **dev** → **Connect** → database **meda_app** → copy the
connection string into `DATABASE_URL`, then:

```bash
npm run db:migrate
```

### Migrations you need to apply

Run `npm run db:migrate` against **every** database you use: local Docker, Neon **dev**, and Neon **main**
(production) before deploying. It only applies what's missing. Everything after `0004` arrived on 2026-12-18 (`0001`–`0004` were already on main the night before; check whether yours has them):

| Migration | What it adds |
|---|---|
| `0005_add_user_profiles` | Names of hosts and guests (`user_profiles`, #27) |
| `0006_add_booking_holds` | Booking holds for paid events (#29) |
| `0007_add_payments` | `payments` table for Chapa (#30) |
| `0008_add_booking_check_in` | `bookings.checked_in_at` (#31) |
| `0009_add_event_cancellation` | `events.cancelled_at`, `user_profiles.email` (#32) |
| `0010_add_group_invites_and_games` | Group invite codes, group games, members-only events (#34) |

Neon **dev** already has all of them (applied on 2026-12-18 with Neon's SQL tools), so you only need to run it for local Docker and for **main**.

To apply them to production, point `DATABASE_URL` at the **main** branch's `meda_app` connection string for
one command, then switch it back:

```bash
DATABASE_URL='postgresql://…main…/meda_app?sslmode=require' npm run db:migrate
```

`npm run db:studio` opens Drizzle Studio to look at the data.

## 4. Email: Mailpit

Locally, every email the app sends (booking confirmations, receipts, host messages, error alerts) goes to
Mailpit, never to a real inbox.

```bash
mailpit            # leave it running
open http://localhost:8025
```

Leave `EMAIL_PROVIDER` and `MAILPIT_URL` empty for the defaults. `EMAIL_PROVIDER=none` turns email off.

In production (`APP_ENV=production`), email goes through Resend: create a key at [resend.com/api-keys](https://resend.com/api-keys) and set
`RESEND_API_KEY`. The default sender (`onboarding@resend.dev`) only delivers to the Resend account's own
address, so verify a domain and set `AUTH_EMAIL_FROM`, `APP_EMAIL_FROM` and `ERROR_ALERT_EMAIL_FROM` before real users.

## 5. Run it

```bash
npm run dev
open http://localhost:3000
```

Sign up with an email you can read (see step 6), enter the 6-digit code, and you land on the dashboard.

## 6. Sign-up codes and password resets in Mailpit (optional)

By default Neon sends sign-up codes and password-reset codes from its own mail server to the real inbox.
To catch them in Mailpit instead:

```bash
npm run dev              # in one terminal
npm run dev:auth-emails  # in another; needs cloudflared and NEON_API_KEY
```

It opens a cloudflared tunnel to your laptop and points the **dev** branch's auth webhooks at
`/api/webhooks/neon-auth`. Ctrl+C turns the webhooks off again. If you have your own tunnel (an ngrok static
domain), set `AUTH_EMAILS_PUBLIC_URL` instead.

## 7. Chapa payments (test mode)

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

## 8. Tickets and check-in

`TICKET_SIGNING_SECRET` signs ticket QR codes. Generate one with `openssl rand -base64 32`. It's optional
locally (it falls back to `NEON_AUTH_COOKIE_SECRET`), but set its own value in production. Changing it makes
every existing ticket code invalid.

Camera scanning on the check-in screen works on any phone, but needs HTTPS or `localhost` (so not
`http://<your-ip>:3000` on an iPhone). Browsers with a built-in QR reader (`BarcodeDetector`, Chrome on
Android) use it; others, iPhones included, download the small jsQR reader when the host starts scanning.

### Ending unpaid holds

A paid booking holds its spots for 15 minutes. `GET /api/cron/end-lapsed-holds` marks lapsed holds as
ended and notifies each guest. It needs `Authorization: Bearer $CRON_SECRET` and is safe to run at any
time. Run it by hand locally:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/end-lapsed-holds
```

In production it runs on a schedule (see §12). Spots free up when the hold ends whether or not it runs;
the job only tidies the booking and tells the guest.

## 9. Maps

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

## 10. Pictures (Neon object storage)

Events and groups can have up to 6 pictures each (issue #78). They are kept in Neon object storage, which is
S3-compatible and has its own buckets per Neon branch.

1. In the Neon Console, open the `meda` project, branch **dev**, then **Storage**. Create a bucket named
   `meda-pictures` with access **public read** (the access can't be changed later).
2. Create storage keys for that branch. Neon shows them as `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and
   `AWS_ENDPOINT_URL_S3`. Put them in `.env` under Meda's own names:
   `PICTURE_S3_ACCESS_KEY_ID`, `PICTURE_S3_SECRET_ACCESS_KEY`, `PICTURE_S3_ENDPOINT`, plus `PICTURE_BUCKET=meda-pictures`.
3. Restart `npm run dev`, open one of your events' **Manage event** page and add a picture.

No bucket yet? Set `PICTURE_STORAGE=database` instead: pictures go into the `stored_picture_files` table and are
served from `/api/pictures/...`. E2E tests run that way. Production must use a bucket.

Removing a picture deletes its file at once. Files left behind (a failed delete, or a deleted group) are
cleaned up by `/api/cron/sweep-pictures`, which `.github/workflows/sweep-pictures.yml` calls hourly with
`CRON_SECRET`.

Held host payouts (issue #82) are decided by `/api/cron/decide-payouts` (hourly, from
`.github/workflows/decide-payouts.yml`): due `MEDA_PAYOUT_DELAY_HOURS` after the event, or held for an admin
at `/admin/payouts` when few tickets were scanned. To try it locally, finish an event with a paid booking, then:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/decide-payouts
```

## 11. Tests

```bash
npm run lint
npm test                 # Vitest, uses PGlite (in-memory Postgres): no database needed
npm run db:up            # e2e needs local Postgres (it creates and migrates `meda_e2e`)
npx playwright install chromium   # once
npm run build            # e2e runs against the production build
npm run test:e2e         # starts that build on its own port; Chapa is faked
```

## 12. Production settings (when you deploy)

The full, ordered list is in [deploy-checklist.md](deploy-checklist.md). In short:

Set these in the app's settings on the host, using the **main** branch values. The image sets `APP_ENV=production` itself:
`DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` (a new value), `NEON_API_KEY`, `NEON_PROJECT_ID`,
`NEON_BRANCH_ID=br-shy-bread-aiz5zdpu`, `RESEND_API_KEY`, the three `*_EMAIL_FROM` senders, `APP_URL`,
`CHAPA_SECRET_KEY` (live key only when you go live), `CHAPA_WEBHOOK_SECRET`, `TICKET_SIGNING_SECRET`, `CRON_SECRET`,
and the picture storage settings for a bucket on the **main** branch (§10).
`DATABASE_URL` must name the `meda_app` database, not the old `neondb`.
Then add the production domain as a trusted origin in Neon Auth, and run the migrations against main (step 3).
The workflow `.github/workflows/end-lapsed-holds.yml` calls `<APP_URL>/api/cron/end-lapsed-holds` every 5 minutes
(§8). Add the repository secrets `APP_URL` (production address) and `CRON_SECRET` (same value as in the app's settings) under
GitHub → Settings → Secrets and variables → Actions; until both exist each run skips.

## 13. The production image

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
keeps the old version running. While a deploy switches over, the old version runs against the new tables, so a
migration must work with both: to remove a column, stop using it in one release and drop it in the next.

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
| `connect ECONNREFUSED 127.0.0.1:5432` | `npm run db:up`, or point `DATABASE_URL` at Neon |
| `relation "payments" does not exist` (or any table) | `npm run db:migrate` |
| Sign-in says the request was refused | You're using the main branch's auth URL locally. Use dev's |
| "Payments are off" on a paid event | Set `CHAPA_SECRET_KEY` and restart `npm run dev` |
| No emails in Mailpit | Is `mailpit` running? Is `EMAIL_PROVIDER` empty or `mailpit`? |
| "Delete my account" shows an error | Set `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_BRANCH_ID` |

## Admin and feature flags locally

After `npm run db:migrate`, sign in once, then make yourself an admin with the bootstrap in the
[feature flag runbook](feature-flags.md#rollout-runbook) (step 2). Payments start off: turn on **Chapa payments** at
`/admin/feature-flags` to try paid events.
