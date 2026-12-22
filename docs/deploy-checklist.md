# First production deploy: checklist

Issue #65. Work through it in order; each step says where to do it. Steps marked **(owner)** need your
accounts and can't be done from a pull request. Nothing here touches the dev branch or your local `.env`.

Values below in `<angle brackets>` are yours to choose. `APP_URL` means the production address, for example
`https://meda.et`, with no trailing slash.

## 1. Before you start

- [ ] Every PR you want live is merged into `main`, and CI on `main` is green.
- [ ] Pick the production domain and add it to the Vercel project (Vercel → Project → Settings → Domains).
- [ ] **Rotate the keys that were pasted into chat** (owner): the Resend API key and the Neon storage key.
      Create new ones, use only the new ones below, then delete the old ones in Resend and Neon.

## 2. Database (Neon, branch `main`, database `meda_app`) (owner)

- [ ] Neon Console → project **meda** → branch **main** → **Connect** → database **meda_app** → copy the
      connection string. Make sure it says `meda_app`, not the old `neondb`.
- [ ] Run every migration against it from your machine (this is the one step that changes production data):
      ```bash
      DATABASE_URL='<main meda_app connection string>' npm run db:migrate
      ```
      It applies whatever in `drizzle/` hasn't run yet and is safe to run again.
- [ ] After signing up on production auth, make yourself an admin with the one-time bootstrap, before deploying:
      [feature flag rollout runbook](feature-flags.md#rollout-runbook), steps 2 and 3.

## 3. Sign-in (Neon Auth on `main`) (owner)

- [ ] Neon Console → branch **main** → **Auth** → **Settings**: copy the auth URL (ends in `/meda_app/auth`).
- [ ] Add `APP_URL` as a trusted origin (domain) in the same screen.
- [ ] Generate a **new** cookie secret for production: `openssl rand -base64 32`.
- [ ] Auth webhooks: point the **main** branch's auth webhook at `<APP_URL>/api/webhooks/neon-auth`, so sign-up
      codes and reset links are sent by Meda (from your verified domain) instead of Neon.
- [ ] Organization settings → API keys: a project-scoped key for **meda** (account deletion uses it).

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

## 6b. Pictures (Neon object storage) (owner)

- [ ] Neon Console → project `meda` → branch **main** → Storage: create a bucket `meda-pictures` with access
      **public read**, and storage keys for it (see `docs/local-setup.md`, Pictures).

## 7. Vercel environment variables (owner)

Vercel → Project → Settings → Environment Variables → **Production**. Every name is described in `.env.example`.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | main branch, `meda_app` (step 2) |
| `NEON_AUTH_BASE_URL` | main branch auth URL (step 3) |
| `NEON_AUTH_COOKIE_SECRET` | the new secret (step 3) |
| `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_BRANCH_ID` | key from step 3; `NEON_BRANCH_ID=br-shy-bread-aiz5zdpu` (main) |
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
| `ADMIN_USER_IDS` | not read by the running app. Set it only in the shell that runs the one-time admin bootstrap (docs/feature-flags.md, MED-6 operating procedure): your Neon Auth user id on **main** (sign up first, then copy it from Auth → Users). Also choose **Make admin** next to your account in Auth → Users, or banning from /admin is refused |
| `CRON_SECRET` | new: `openssl rand -base64 32` (once the hold-ending job, #64, is merged) |
| `NEXT_PUBLIC_GEOAPIFY_API_KEY` | step 6 (once #62 is merged) |
| `PICTURE_BUCKET`, `PICTURE_S3_ENDPOINT`, `PICTURE_S3_ACCESS_KEY_ID`, `PICTURE_S3_SECRET_ACCESS_KEY` | step 6b (main branch's bucket and keys) |

Leave `EMAIL_PROVIDER`, `MAILPIT_URL`, `PICTURE_STORAGE`, `CHAPA_API_URL`, `NEON_DEV_BRANCH_ID` and `AUTH_EMAILS_PUBLIC_URL` unset.

- [ ] All of the above set, then **Redeploy** (public `NEXT_PUBLIC_` values are built into the page).

## 8. Scheduled job (owner, once #64 is merged)

- [ ] GitHub → Settings → Secrets and variables → Actions: add `APP_URL` and `CRON_SECRET` (same value as in
      Vercel). The **End lapsed holds** workflow then runs every 5 minutes; run it once by hand from the Actions
      tab and check it answers with `{"events":…,"holds":…}`. The **Sweep removed pictures** workflow uses the
      same secrets and runs hourly; run it once and check it answers `{"deleted":0}`.

## 9. Smoke test on production

Use two accounts (two browsers) and Chapa's test key first.

- [ ] Sign up with a real inbox: the code arrives from your domain, not from Neon.
- [ ] Sign in, sign out, reset the password.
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

- Error alerts go to `ERROR_ALERT_EMAIL_TO` with an incident id; Vercel → Logs has the same entry.
- Roll back from Vercel → Deployments → the previous deployment → **Promote**. Migrations are additive, so the
  previous build keeps working against the migrated database.
