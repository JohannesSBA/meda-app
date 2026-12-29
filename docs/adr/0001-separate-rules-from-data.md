# ADR 0001: Separate business rules from database code

- Status: accepted (2026-12-18, issue #39)
- Context owner: overnight agent run; review welcome

## Context

Issue #39 asked to find where business rules and database access were mixed, and to fix the
layout before booking (#29) and payments (#30) add the most rules. What we found on `main`:

| Where | Mixed together |
| --- | --- |
| `lib/groups.ts` | form validation (`parseNewGroup`), group rules and three queries |
| `lib/event-search.ts` | URL parsing (`parseSearchQuery`, `searchWords`, `escapeLike`) and the query |
| `lib/my-events.ts` | the hosting-vs-booked rule (`roleFor`) next to the query |
| `lib/event-search.ts`, `lib/my-events.ts` | **the same "event has finished" rule written twice in SQL**, with no TypeScript version |
| `lib/db/client.ts` | Neon reached over HTTP, which **can't run interactive transactions**, so booking couldn't take a seat safely on Neon |

The good parts were already there: every query function takes the database as its first
argument (so PGlite tests can pass their own), and pages report failures with
`withErrorReporting`.

## Decision

**1. One folder per area, split by what the code depends on.**

```
lib/<area>/
  rules.ts      pure TypeScript: validation, domain rules, types. No Drizzle, no getDb(), no Next.
                Unit-tested without a database. Client components may import it.
  queries.ts    data access: takes `db: Database` (or a transaction) first, returns domain values.
                No forms, no pages, no getDb(). Tested against PGlite (tests/support/test-db.ts).
  service.ts    (only when needed) use cases that combine several queries, a transaction, or
                side effects such as email, payments and notifications. Calls getDb() and reports errors.
```

Areas today: `lib/events/` (rules, search, queries), `lib/groups/`, `lib/notifications/`,
`lib/profile/`, `lib/account/`. Copy (`lib/*-copy.ts`) stays where it is until Amharic (#35).

**2. Pages and actions.** A simple read may call a query with `getDb()` and `withErrorReporting`
in the page, as today. Anything with more than one step (booking, paying, cancelling) goes
through `lib/<area>/service.ts`, so the page never orders the steps itself.

**3. Transactions.** Neon is now reached through its serverless driver's WebSocket `Pool`
(Node 22's built-in WebSocket, no new dependency) instead of HTTP. Every `Database`, on Neon,
local Postgres and PGlite, supports `db.transaction(async (tx) => …)`, and `tx` is itself a
`Database`, so query functions work unchanged inside a transaction. `tests/queries.tests/db-transaction.test.ts`
pins that contract. Services open the transaction; queries never do.

**4. Shared rules have one home.** "An event has finished" is `hasFinished` in
`lib/events/rules.ts`, and its SQL twin `finishedSql` in `lib/events/queries.ts`. A test checks they
agree at the boundary. New rules that must run in SQL follow the same pairing.

## Consequences

- Booking and payments can check and take seats in one transaction on every database.
- The WebSocket pool costs a connection handshake on a cold start that HTTP didn't. The Node
  runtime reuses the pool across requests in one instance. If cold starts hurt, a later
  change can use HTTP for reads and the pool only for transactions.
- Not verified against real Neon from the agent's sandbox (it can't reach `*.neon.tech`). The owner
  should run the app against Neon dev once (see docs/local-setup.md) to confirm.
