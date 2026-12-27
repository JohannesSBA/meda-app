# First production deploy: checklist

Issue #65. Work through it in order; each step says where to do it. Steps marked **(owner)** need your
accounts and can't be done from a pull request. Nothing here touches the dev branch or your local `.env`.

Values below in `<angle brackets>` are yours to choose. `APP_URL` means the production address, for example
`https://meda.et`, with no trailing slash.

## 1. Before you start

- [ ] Every PR you want live is merged into `main`, and CI on `main` is green.
- [ ] `release` is protected: GitHub → Settings → Rules lists a rule for it (pull requests only, green CI, no deletion).
- [ ] Pick the production domain and point it at the app on AletCloud.
- [ ] **Rotate the keys that were pasted into chat** (owner): the Resend API key and the old picture
      storage key. Use only new ones below, and delete the old ones where they were made.

## 2. Database (AletCloud) (owner)

- [ ] Create a Postgres 17 database named `meda_app` on a plan **with backups**, private to the app, and copy its
      connection string. It starts empty: everyone signs up again.
- [ ] Nothing to migrate by hand: the app's container applies every migration in `drizzle/` before it starts
      (`docs/local-setup.md`, step 12).
- [ ] After signing up on the production app and entering the emailed code, make yourself an admin:
      `DATABASE_URL='<connection string>' npm run admin -- grant <your email>`. Do this straight after the first deploy:
      until Meda has an admin, anyone can sign up. After that, only invited people can while *Public marketplace* is off.
      Then open `/admin` and set up the second step, and keep the backup codes somewhere safe.
      Until you do, your password alone could set it up for someone else.

## 3. Sign-in (owner)

- [ ] Generate a **new** `BETTER_AUTH_SECRET` for production: `openssl rand -base64 32`. Changing it later signs everyone out and
      breaks every second step: each needs `npm run admin -- reset-second-step <email>`.
- [ ] Sign-in limits count tries per network address, read from the last entry of `X-Forwarded-For`. Check on AletCloud that
      this entry is the visitor's address: if it's the platform's own, everyone shares one limit.

## 4. Email (Resend) (owner)

- [ ] Resend → Domains: add and verify the sending domain (DNS records at your registrar).
- [ ] Create a new API key (see step 1).
- [ ] Decide the senders, for example `Meda <hello@<domain>>`, `Meda <no-reply@<domain>>`.
- [ ] Decide the public contact address for `/contact` (a shared inbox, not a personal one).

## 5. Payments (Chapa) (owner)

- [ ] Chapa dashboard: finish business verification so the account can go live.
- [ ] Settings → Webhooks: URL `<APP_URL>/api/payments/chapa/webhook`, and a new secret hash.
- [ ] Keep the **test** key for the first smoke test (step 9); switch to the live key only when you're ready to
      take real money.
- [ ] Decide Meda's fee (`MEDA_FEE_PERCENT`, 5 until you say otherwise) and update the pending note on
      How Meda works when you do.
- [x] Held host payouts: 72 hours after the event, 30% of paid spots checked in (`MEDA_PAYOUT_DELAY_HOURS`,
      `MEDA_PAYOUT_MIN_CHECK_IN_PERCENT`; owner confirmed 2026-12-19). Leave both unset to use them.
- [ ] New-host limits (`MEDA_NEW_HOST_TICKET_CAP` 50, `MEDA_NEW_HOST_SALES_CAP_ETB` 25000, `MEDA_HOST_CAP_GROWTH` 2):
      leave unset for the defaults, or change them and How Meda works ("Selling paid tickets") together.
- [ ] Reported events (`MEDA_REPORT_PAUSE_THRESHOLD` 3, `MEDA_REPORTS_PER_DAY` 5): leave unset for the
      defaults, or change them and How Meda works ("Reporting an event") together.
- [ ] Red-flag review (`MEDA_REVIEW_NEW_ACCOUNT_DAYS` 7, `MEDA_REVIEW_HIGH_PRICE_ETB` 1000, `MEDA_REVIEW_BURST_EVENTS` 3,
      `MEDA_REVIEW_BURST_HOURS` 24): leave unset for the defaults, or change them and How Meda works
      ("Checks before a paid event goes live") together.

## 6. Maps (Geoapify) (owner)

- [ ] Create a Geoapify project and key (see `docs/local-setup.md`, Maps) and restrict it to the production
      domain.

## 6b. Pictures (AletCloud storage) (owner)

- [ ] Create a bucket `meda-pictures` that anyone can read, and keys for it.
- [ ] After the first deploy, add a picture, open it while signed out, and remove it (step 9).

## 7. App settings on AletCloud (owner)

The app reads these when it starts. Every name is described in `.env.example`. The image sets `APP_ENV=production`
itself, and the app doesn't start without `APP_URL`.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the connection string (step 2) |
| `DATABASE_POOL_SIZE` | optional, default 3, which fits the free database (10 connections, some kept for its superuser). On a larger plan, set at most a third of its connections |
| `BETTER_AUTH_SECRET` | the new secret (step 3) |
| `APP_URL` | production address |
| `RESEND_API_KEY` | the new key (step 4) |
| `APP_EMAIL_FROM`, `AUTH_EMAIL_FROM`, `ERROR_ALERT_EMAIL_FROM` | senders on the verified domain |
| `ERROR_ALERT_EMAIL_TO` | who gets error alerts |
| `MEDA_CONTACT_EMAIL` | public contact address |
| `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET` | step 5 |
| `MEDA_FEE_PERCENT` | step 5 (optional, default 5) |
| `MEDA_PAYOUT_DELAY_HOURS`, `MEDA_PAYOUT_MIN_CHECK_IN_PERCENT` | step 5 (optional, defaults 72 and 30) |
| `MEDA_NEW_HOST_TICKET_CAP`, `MEDA_NEW_HOST_SALES_CAP_ETB`, `MEDA_HOST_CAP_GROWTH` | step 5 (optional, defaults 50, 25000 and 2) |
| `MEDA_REPORT_PAUSE_THRESHOLD`, `MEDA_REPORTS_PER_DAY` | step 5 (optional, defaults 3 and 5) |
| `MEDA_REVIEW_NEW_ACCOUNT_DAYS`, `MEDA_REVIEW_HIGH_PRICE_ETB`, `MEDA_REVIEW_BURST_EVENTS`, `MEDA_REVIEW_BURST_HOURS` | step 5 (optional, defaults 7, 1000, 3 and 24) |
| `TICKET_SIGNING_SECRET` | new: `openssl rand -base64 32`. Never change it after launch: old tickets stop scanning |
| `CRON_SECRET` | new: `openssl rand -base64 32` (once the hold-ending job, #64, is merged) |
| `GEOAPIFY_API_KEY` | step 6 (once #62 is merged) |
| `PICTURE_BUCKET`, `PICTURE_S3_ENDPOINT`, `PICTURE_S3_ACCESS_KEY_ID`, `PICTURE_S3_SECRET_ACCESS_KEY` | step 6b |

Leave `EMAIL_PROVIDER`, `MAILPIT_URL`, `PICTURE_STORAGE` and `CHAPA_API_URL` unset.

- [ ] Connect AletCloud to the `release` branch, never `main`.
- [ ] All of the above set, then cut the first release ([Releasing](releasing.md)). The "App started" email names the commit that is live.

## 8. Scheduled job (owner, once #64 is merged)

- [ ] GitHub → Settings → Secrets and variables → Actions: add `APP_URL` and `CRON_SECRET` (same value as in
      step 7). The **End lapsed holds** workflow then runs every 5 minutes; run it once by hand from the Actions
      tab and check it answers with `{"events":…,"holds":…}`. The **Sweep removed pictures** workflow uses the
      same secrets and runs hourly; run it once and check it answers `{"deleted":0}`.

## 9. Smoke test on production

Use two accounts (two browsers) and Chapa's test key first.

- [ ] Sign up with a real inbox: the code arrives from your domain.
- [ ] Sign in, sign out, reset the password.
- [ ] Signed out, `/` goes to sign-in and `/events` is not found: the public side starts off
      ([what that means](feature-flags.md#operator-guide)). The steps below that browse or book need it on. Turn
      **Public marketplace** on at `/admin/feature-flags` for them, and off again after if Meda isn't open to everyone yet.
- [ ] Host: create a free event; it shows in the list and on the map, with map tiles loading.
- [ ] Host: add two pictures on Manage event and make the second the cover; it shows on the event page and in
      the events list. Remove one.
- [ ] Guest: book the free event, get the confirmation email and the ticket; the host checks them in by scanning
      the QR code on a phone.
- [ ] As admin, open `/admin/feature-flags`, run the pilot check, then turn on **Chapa payments** (it starts off:
      [runbook](feature-flags.md#rollout-runbook), steps 5 and 6).
- [ ] Host: create a paid event. Guest: book it, pay with a Chapa test number, get the ticket.
- [ ] Guest: cancel the paid booking. As admin, open `/admin/refunds` and refund it through Chapa.
- [ ] The footer's policy pages open, and `/contact` shows the contact address.
- [ ] Delete the test accounts from Settings.
- [ ] Switch `CHAPA_SECRET_KEY` to the live key, redeploy, and repeat the paid booking with a small real amount;
      refund it.

## If something goes wrong

- Error alerts go to `ERROR_ALERT_EMAIL_TO` with an incident id; the app's log has the same entry.
- Go back to the version before with [Undo a release](releasing.md#undo-a-release).
