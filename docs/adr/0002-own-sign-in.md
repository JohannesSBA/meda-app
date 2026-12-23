# ADR 0002: Run sign-in ourselves with Better Auth

- Status: accepted (2026-12-22, MED-23)

## Context

Names, emails, passwords and sessions lived in Neon Auth, in the United States. The owner decided to leave Neon and
host Meda in Ethiopia, so accounts have to live in Meda's own Postgres. Nothing is deployed yet, so there were no
accounts to move.

## Decision

Better Auth runs inside the app (`lib/auth/create-auth.ts`) on five tables in our database: `users`, `accounts`,
`sessions`, `verifications` and `auth_attempts`.

- **Server only.** Server Actions call `auth.api`. There is no public `/api/auth` route, so the screens Meda has are the
  only way in.
- **Our own limits.** Better Auth's rate limits cover only its HTTP route, so `lib/auth/attempt-limits.ts` counts tries per
  email and per network address in Postgres. It stores keyed hashes, not the email or address.
- **Codes.** Six digits, 5 minutes, three wrong tries, stored as a keyed hash.
- **Sessions.** Rows in our database, checked on every request, so a ban, a new password or a deleted account ends them
  at once. They last 7 days. `proxy.ts` renews them once a day; pages never do, because they can't set cookies.
- **Bans and "View Meda as"** are ours (`account_bans`, `lib/auth/view-as-plugin.ts`) instead of Better Auth's admin
  plugin, which adds its own roles, ban columns and endpoints next to the ones Meda already has.

## Consequences

- Deleting or banning an account is one transaction, where it used to be a database write and a call to Neon.
- Meda is responsible for keeping Better Auth up to date. Its version is pinned.
- Behind a proxy that hides visitors' addresses, everyone would share one limit: the deploy checklist has a check.
