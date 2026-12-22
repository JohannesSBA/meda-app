# Feature flags

Guides: [adding and using a flag](#developer-guide) · [running flags and admins](#operator-guide) ·
[first rollout](#rollout-runbook) · [validation results](#validation-results-med-14) · [follow-ups](#follow-ups).
The sections before them record the original design (MED-5) and the admin cutover (MED-6).

## Contract

Global boolean flags have immutable lower_snake_case keys, names, descriptions, and an explicit client-visible classification. New flags start off. The database stores enabled state; absence, unknown keys, and unavailable storage deny gated work. No cross-request server cache. A completed update takes effect on the next evaluation; operations that already passed their check may finish. Jobs check at execution time before protected side effects. Flags never replace authorization.

Server Components load initial client-safe values beneath Suspense; a client boundary refreshes on navigation/refocus. Controls remain hidden until an enabled value is known. Stale browser controls can never authorize work. Management is independent of product flags and inaccessible to impersonated sessions. Management operations recheck database admin status and atomically save state plus old/new audit values. Concurrent toggles use row locks and stale-value rejection.

## Verified repository integration points

- `lib/db/schema.ts`: `user_profiles` currently has no admin column. Neon Auth owns sign-ins separately; Meda profiles historically materialize through `lib/people/queries.ts:rememberPerson` only after activity.
- `lib/admin/rules.ts`: current source of authority is `ADMIN_USER_IDS`; all admin pages/actions, the header, and target-account protections must migrate together. Neon role is separately required for Neon ban/impersonation APIs.
- `lib/auth/server.ts`: signed-in session boundary; synchronize a profile after authentication, never trust user-supplied admin fields.
- `lib/account/queries.ts`: account deletion must anonymize new audit actors while preserving operational history.
- `lib/routes.ts`: add `/admin/feature-flags` to ADMIN_ROUTES; retain the existing 404 behavior for non-admins, including signed-out visitors.
- Follow existing `rules.ts` / `queries.ts` / `service.ts` layering, Drizzle migrations, PGlite integration tests, English/Amharic copy, error reporting, and Server Actions.

## Admin cutover and recovery

Add `user_profiles.is_admin NOT NULL DEFAULT false`. Run a deliberate one-time bootstrap using the existing ADMIN_USER_IDS values against the intended database before deploying database-only authorization. Bootstrap inserts profiles for legacy admins not yet materialized; never regrant privileges during normal requests or repeat deployment. Backfill known Neon users where the Neon table is available and synchronize future authenticated users through rememberPerson. Ordinary profile upserts explicitly whitelist name/email and never modify is_admin. Database credentials remain server-only; no public database write endpoint exists.

Recovery and later grants/revocations use a trusted operator command or direct database access, not a general profile endpoint. Revocation takes effect on the next server authorization lookup even if Neon session claims are cached. Neon admin role alone does not grant Meda admin status.

## Pilot and later product gating

Use an infrastructure-only demonstration for initial acceptance; defer real product gating to MED-16 after infrastructure validation. Chapa is the sole selected existing capability. Inventory `lib/payments/service.ts`, `checkout.ts`, `chapa.ts`, `lib/payouts/service.ts`, settings payout UI, paid-event selling checks, booking payment actions, return-page reconciliation, and `/api/payments/chapa/{callback,webhook}`.

Keep checkout, bank lookup/subaccount setup, and related new-payment UI under one product flag. Before disabling any verification/refund path, define durable recovery for money already received or owed. Callbacks, refunds, and reconciliation must not be discarded merely because new sales are off. Free bookings remain independent. Track all related Chapa controls in MED-16; no unrelated feature candidates are justified yet.

## MED-6 operating procedure

1. Deploy/apply migration 0025 while the prior version still runs. It adds a false admin default and backfills existing Neon accounts without granting access.
2. With the intended DATABASE_URL and verified legacy ADMIN_USER_IDS, run `npx tsx scripts/bootstrap-admin-identity.ts --apply` once. The command preserves existing names/emails and creates inactive admin profiles as needed. Review `SELECT user_id, is_admin FROM user_profiles WHERE is_admin` using trusted operator access before switching application versions.
3. Deploy the database-authorized code. No runtime fallback to environment ids is provided. Keep the database reachable; failures deny access with the existing error boundary/reporting.
4. For later grants/revocations, use a trusted database connection: `UPDATE user_profiles SET is_admin = false, updated_at = now() WHERE user_id = '<verified-id>';` (true grants). Verify the affected row count and the next authenticated request. The internal `setAdminAccess` helper also refuses absent profiles. A bootstrap rerun intentionally does nothing, even if all admins were revoked; do not delete its marker to recover access.
5. A rollback to the old application version restores its environment-based semantics; review the old environment allowlist first so it does not restore revoked access. Leave the additive database migration in place.

Successful Meda sign-ups materialize profiles from the auth provider response, including unverified accounts. Previously inactive or externally created Neon accounts are materialized at their first authenticated Meda request; unknown profiles deny admin access. No runtime code writes authorization from client-supplied data. No production migration/bootstrap is performed by this development task.

## Developer guide

**Add a flag**

1. Add the key (lower_snake_case, never renamed) to `FEATURE_KEYS` and `FEATURE_REGISTRY` in `lib/feature-flags/rules.ts`. `clientVisible: true` lets browsers read whether it is on.
2. Add its name and description in English and Amharic to `lib/feature-flags-copy.ts`; the build fails without them.
3. Add a migration that inserts the row and leaves it off: `npx drizzle-kit generate --custom --name add_<key>_flag`, then `INSERT INTO feature_flags (key) VALUES ('<key>') ON CONFLICT (key) DO NOTHING;`.
4. Update the policy pages if the flag changes something they describe (AGENTS.md §18).

**Guard the server first.** The browser is never trusted. Authorize the person, then check the flag before any side effect:

- A whole operation: `runWithFeature("<key>", () => …)` from `lib/feature-flags/guard.ts`.
- Inside a transaction: `readFeatureFlag(tx, "<key>")`, so the check doesn't wait for a second connection. An error there fails the transaction, which also refuses the work.
- Elsewhere on the server: `featureEnabled("<key>")`. Unknown keys and storage errors count as off and are reported.
- Scheduled jobs check when they run, not when they were queued.

**Then the screen.** Wrap the feature in `<FeatureGate feature="<key>" fallback={…}>` or read `useFeature("<key>")`. Both need the `(app)` layout's provider. Handle the server's refusal too, because a screen can be older than the switch.

**What people see when a flag changes.** Open screens recheck when the person navigates, changes the query, or returns to the tab, and after an admin saves. During a recheck the feature is hidden but keeps what was typed. A screen that does none of these keeps showing the feature until its next action, which the server refuses. Work that already passed its check finishes.

**Test** the flag off, on, and turned off while a screen is open, and prove the off path writes nothing and calls no vendor. `createTestDb()` starts with every flag off. In e2e, wrap a test that toggles a flag in `withFlagToItself` (`e2e/feature-flags.ts`). A flag other specs depend on needs its own Playwright project, like `e2e/payments-off.spec.ts`.

**Retire a flag** once its feature is permanent: remove the gates and guards, the copy and the registry entry in one PR and deploy it. Leave the `feature_flags` row, because its history points to it. A key is never reused.

## Operator guide

**Turn a feature on or off**: Admin → Feature Flags (`/admin/feature-flags`). The change applies to the next request, with no deploy.

- "Someone changed this feature": another admin saved first. The screen now shows the current state; decide again.
- "The change could not be saved": nothing changed. Try again, then check the error alert email for `feature_flags.change`.
- Features disappear for everyone and alerts name `feature_flags.evaluate` or `feature_flags.client_read`: the database can't be read, so every flag counts as off. Fix the database; saved states come back by themselves.

**See who changed what**: the screen lists the last 30 changes. For all of them: `SELECT * FROM feature_flag_changes ORDER BY created_at DESC;`. Changes by a deleted admin stay, without their identity.

**`chapa_payments` off** stops new paid bookings, checkout, publishing paid events and bank account setup. Free bookings, cancellations, payments already started at Chapa, and refunds continue.

**Admins**: give, remove or recover access with step 4 of the [MED-6 operating procedure](#med-6-operating-procedure). If every admin has lost access, the same `UPDATE` on your own user id restores it; running the bootstrap again doesn't. Banning and "View as" also need Neon's admin role (Neon Auth → Users → Make admin).

## Rollout runbook

Do this for each database (dev first). Migrations and grants change real data, so check `DATABASE_URL` each time.

1. **Migrate** while the old version still runs: `DATABASE_URL='…' npm run db:migrate`. It applies 0025 (admin column) and 0026 (flags), plus anything earlier that is pending. All flags start off.
2. **Bootstrap admins**: `DATABASE_URL='…' ADMIN_USER_IDS='<your Neon Auth user id>' npx tsx scripts/bootstrap-admin-identity.ts --apply`. It must answer "Database admin identity bootstrapped."
3. **Check** `SELECT user_id, is_admin FROM user_profiles WHERE is_admin;` lists exactly the intended people. Skipping this locks everyone out of `/admin` after the deploy.
4. **Deploy** the new version. New Chapa payments are now **off** until step 6.
5. **Pilot check** on `/admin/feature-flags`: turn on *Feature flag preview*, press *Check preview backend* and see that it ran, reload and see it is still on, then turn it off and see the preview disappear. A non-admin account must get "This page could not be found."
6. **Turn on *Chapa payments***, then book a paid event with a Chapa test number and refund it.

**Roll back**: to stop a feature, turn its flag off; no deploy is needed. To go back a version, promote the previous deployment and leave the migrations in place. That version reads admins from `ADMIN_USER_IDS` and ignores flags, so first set `ADMIN_USER_IDS` to the people who should still be admins, or nobody will be. Database grants are kept for when you deploy forward again.

## Validation results (MED-14)

Run on 2026-12-22 against the production build and a real Postgres, at desktop and phone sizes.

| What must hold | Proof |
| --- | --- |
| Nobody can make themselves an admin; environment ids grant nothing | `lib/admin/access.test.ts`, `lib/people/service.test.ts` |
| Granting and revoking apply within the same session | `e2e/admin-identity.spec.ts` |
| Signed-out people, non-admins and an admin viewing as someone can't read or change flags | `e2e/feature-flags.spec.ts`, `lib/feature-flags/manage.test.ts` |
| Requests from another site, malformed values and unknown keys change nothing | `lib/feature-flags/manage.test.ts` |
| Unavailable storage turns features off and is reported | `lib/feature-flags/service.test.ts` |
| State and history are saved together or not at all | `lib/feature-flags/manage.test.ts` |
| Simultaneous changes: one wins, the rest are told, one history entry | `e2e/feature-flags.spec.ts` (real Postgres) |
| A saved state survives a reload; an outdated screen is refused and recovers | `e2e/feature-flags.spec.ts` |
| Pilot: on, used, off, direct call refused, on again, for an admin and a regular person | `e2e/feature-flags.spec.ts` |
| Payments off: no hold, no payment row, no call to Chapa; free bookings work | `lib/feature-flags/chapa.test.ts`, `e2e/payments-off.spec.ts` |
| Payments off: a checkout already under way settles, and refunds work | `e2e/payments-off.spec.ts`, `lib/payments/checkout.test.ts` |
| Rechecks hide the feature, keep typed input, and ignore late answers | `components/feature-flags/provider.test.tsx`, `new-event-form-payments.test.tsx` |

**Gaps**: nothing here has run against Neon or a deployed site; the runbook's steps 3, 5 and 6 cover that. The Amharic wording still needs a native speaker.

## Follow-ups

Not part of this project: flags for a share of people or for named accounts, scheduled changes, and an alert when a flag changes. File an issue when one is needed.
