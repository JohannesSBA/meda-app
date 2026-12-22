# Feature flags (MED-5)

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
