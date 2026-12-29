# Feature flags

Guides: [adding and using a flag](#developer-guide) · [running flags and admins](#operator-guide) ·
[first rollout](#rollout-runbook) · [validation results](#validation-results-med-14) · [follow-ups](#follow-ups).
The sections before them record the original design (MED-5).

## Contract

Global boolean flags have immutable lower_snake_case keys, names, descriptions, and an explicit client-visible classification. New flags start off. The database stores enabled state; absence, unknown keys, and unavailable storage deny gated work. No cross-request server cache. A completed update takes effect on the next evaluation; operations that already passed their check may finish. Jobs check at execution time before protected side effects. Flags never replace authorization.

Server Components load initial client-safe values beneath Suspense; a client boundary refreshes on navigation/refocus. Controls remain hidden until an enabled value is known. Stale browser controls can never authorize work. Management is independent of product flags and inaccessible to impersonated sessions. Management operations recheck database admin status and atomically save state plus old/new audit values. Concurrent toggles use row locks and stale-value rejection.

## Verified repository integration points

- `lib/admin/access.ts`: who is an admin, read from `users.role` on every decision.
- `lib/auth/server.ts`: signed-in session boundary; never trust user-supplied admin fields.
- `lib/account/queries.ts`: account deletion must anonymize new audit actors while preserving operational history.
- `lib/routes.ts`: add `/admin/feature-flags` to ADMIN_ROUTES; retain the existing 404 behavior for non-admins, including signed-out visitors.
- Follow existing `rules.ts` / `queries.ts` / `service.ts` layering, Drizzle migrations, PGlite integration tests, English/Amharic copy, error reporting, and Server Actions.

## Pilot and later product gating

Use an infrastructure-only demonstration for initial acceptance; defer real product gating to MED-16 after infrastructure validation. Chapa is the sole selected existing capability. Inventory `lib/payments/service.ts`, `checkout.ts`, `chapa.ts`, `lib/payouts/service.ts`, settings payout UI, paid-event selling checks, booking payment actions, return-page reconciliation, and `/api/payments/chapa/{callback,webhook}`.

Keep checkout, bank lookup/subaccount setup, and related new-payment UI under one product flag. Before disabling any verification/refund path, define durable recovery for money already received or owed. Callbacks, refunds, and reconciliation must not be discarded merely because new sales are off. Free bookings remain independent. Track all related Chapa controls in MED-16; no unrelated feature candidates are justified yet.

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

**Test** the flag off, on, and turned off while a screen is open, and prove the off path writes nothing and calls no vendor. `createTestDb()` starts with every flag off. In e2e, wrap a test that toggles a flag in `withFlagToItself` (`tests/support/browser/feature-flags.ts`). A flag other specs depend on needs its own Playwright project, like `tests/browser.tests/payments-off.spec.ts` and `tests/browser.tests/public-side-off.spec.ts`.

**Retire a flag** once its feature is permanent: remove the gates and guards, the copy and the registry entry in one PR and deploy it. Leave the `feature_flags` row, because its history points to it. A key is never reused.

## Operator guide

**Turn a feature on or off**: Admin → Feature Flags (`/admin/feature-flags`). The change applies to the next request, with no deploy.

- "Someone changed this feature": another admin saved first. The screen now shows the current state; decide again.
- "The change could not be saved": nothing changed. Try again, then check the error alert email for `feature_flags.change`.
- Features disappear for everyone and alerts name `feature_flags.evaluate` or `feature_flags.client_read`: the database can't be read, so every flag counts as off. Fix the database; saved states come back by themselves.

**See who changed what**: the screen lists the last 30 changes. For all of them: `SELECT * FROM feature_flag_changes ORDER BY created_at DESC;`. Changes by a deleted admin stay, without their identity.

**`chapa_payments` off** stops new paid bookings, checkout, publishing paid events and bank account setup. Free bookings, cancellations, payments already started at Chapa, and refunds continue.

**`public_marketplace` off** (MED-59) keeps Meda to partners and the people they invite:

- `/` goes to sign-in. `/events`, host profiles and their API routes are "not found", also for signed-in people. Every event counts as private, whatever its host chose: only the people who run it, guests who already booked and admins open its page.
- Creating an account needs a partner invite for that address that hasn't expired. Existing accounts sign in as usual. On a database with no admin yet, anyone can sign up, so that you can make your own account an admin.
- Regular accounts can't add events. Partners can, without the choice of who sees them.
- Admins still see all of it, to check it before turning it on. The home page shows only once the flag is on.
- What hosts chose is kept: events saved as public or link-only show again once the flag is on. Shared caches can keep the map's pins for up to a minute after it is turned off.

**`partner_onboarding` off** (MED-76) sends new partners' owners to the calendar, and `/partner/setup` is "not found". Their answers and skipped steps are kept, and an owner who wasn't through goes on there once it is on. It does nothing while `partner_workspace` is off.

**Admins**: `npm run admin -- grant <email>` makes an account an admin and `npm run admin -- remove <email>` takes that away, on the database in `DATABASE_URL`. The person must have signed up and confirmed their email. It applies to their next page, and works when every admin has lost access.

## Rollout runbook

Do this for each database (dev first). Migrations and grants change real data, so check `DATABASE_URL` each time.

1. **Migrate** while the old version still runs: `DATABASE_URL='…' npm run db:migrate`. All flags start off.
2. **Deploy** the new version. New Chapa payments are **off** until step 6, and the public side until you turn it on.
3. **Make yourself an admin**: sign up, enter the emailed code, then `DATABASE_URL='…' npm run admin -- grant <email>`.
4. Leave ***Public marketplace*** off until Meda opens to everyone. Turn it on for a database you test the public pages on.
5. **Pilot check** on `/admin/feature-flags`: turn on *Feature flag preview*, press *Check preview backend* and see that it ran, reload and see it is still on, then turn it off and see the preview disappear. A non-admin account must get "This page could not be found."
6. **Turn on *Chapa payments***, then book a paid event with a Chapa test number and refund it.

**Roll back**: to stop a feature, turn its flag off; no deploy is needed. To go back a version, promote the previous deployment and leave the migrations in place.

## Validation results (MED-14)

Run on 2026-12-22 against the production build and a real Postgres, at desktop and phone sizes.

| What must hold | Proof |
| --- | --- |
| Nobody is an admin by default, and only a confirmed account can become one | `tests/services.tests/admin-access.test.ts` |
| Granting and revoking apply within the same session | `tests/browser.tests/admin-identity.spec.ts` |
| Signed-out people, non-admins and an admin viewing as someone can't read or change flags | `tests/browser.tests/feature-flags.spec.ts`, `tests/services.tests/feature-flags-manage.test.ts` |
| Requests from another site, malformed values and unknown keys change nothing | `tests/services.tests/feature-flags-manage.test.ts` |
| Unavailable storage turns features off and is reported | `tests/services.tests/feature-flags.test.ts` |
| State and history are saved together or not at all | `tests/services.tests/feature-flags-manage.test.ts` |
| Simultaneous changes: one wins, the rest are told, one history entry | `tests/browser.tests/feature-flags.spec.ts` (real Postgres) |
| A saved state survives a reload; an outdated screen is refused and recovers | `tests/browser.tests/feature-flags.spec.ts` |
| Pilot: on, used, off, direct call refused, on again, for an admin and a regular person | `tests/browser.tests/feature-flags.spec.ts` |
| Payments off: no hold, no payment row, no call to Chapa; free bookings work | `tests/services.tests/feature-flags-chapa.test.ts`, `tests/browser.tests/payments-off.spec.ts` |
| Payments off: a checkout already under way settles, and refunds work | `tests/browser.tests/payments-off.spec.ts`, `tests/services.tests/payments-checkout.test.ts` |
| Public side off: visitors, regular accounts and partners get none of it; invited people sign up; guests keep their bookings; admins see everything | `tests/services.tests/public-side.test.ts`, `tests/browser.tests/public-side-off.spec.ts` |
| Rechecks hide the feature, keep typed input, and ignore late answers | `tests/screens.tests/feature-flags-provider.test.tsx`, `tests/screens.tests/new-event-form-payments.test.tsx` |

**Gaps**: nothing here has run on a deployed site; the runbook's steps 3 to 6 cover that. The Amharic wording still needs a native speaker.

## Follow-ups

Not part of this project: flags for a share of people or for named accounts, scheduled changes, and an alert when a flag changes. File an issue when one is needed.
