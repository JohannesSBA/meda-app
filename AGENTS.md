# AGENTS.md

Standards for anyone (human or AI agent) changing this repo. Read this before writing code.
Items marked **[GUESS]** are proposals that have not been confirmed yet.

## 1. What this project is

- **Meda** is an event platform for people in Ethiopia. Anyone can create an event; others can browse events (as a paginated list, on a map, and more), book a reservation, and buy tickets paid through **Chapa**.
- Meda is for any kind of event (issue #47): run clubs, fitness and wellness, football and other sports, social, music and culture, talks. Football was the first focus; the code stays general: an event is an event, its type comes from `lib/events/categories.ts`, and sport-specific fields hang off it instead of being baked into the core model.
- Stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS 4, ESLint 10.
- `next.config.ts` turns on `cacheComponents` and `partialPrefetching`. These change how data fetching and caching work, so read the matching guide in `node_modules/next/dist/docs/` before touching data loading.

## 2. Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Dev server | `npm run dev` |
| Lint | `npm run lint` |
| Check nothing names a host Meda has left | `npm run check:old-hosts` |
| Build (also type-checks) | `npm run build` (runs `scripts/build.ts`: `next build`, then emails whether it passed) |
| Unit and integration tests | `npm test` (Vitest; `npm run test:watch` while working) |
| End-to-end tests | `npm run db:up`, then `npm run build && npm run test:e2e` (Playwright, runs against the production build and its own `meda_e2e` database, see `tests/support/browser/database.ts`) |
| Make an account an admin (or `remove`) | `npm run admin -- grant <email>` |
| Let someone in who lost their phone and backup codes | `npm run admin -- reset-second-step <email>` |
| Run the production image locally, with Postgres and Mailpit | `npm run docker:up` (http://localhost:3000; `docs/local-setup.md`, step 12) |
| Check a built image starts and migrates safely | `docker build --tag meda-app . && npm run docker:check` |
| Start / stop local Postgres (Docker) | `npm run db:up` / `npm run db:down` (`npm run db:reset` wipes its data) |
| New migration after editing `lib/db/schema.ts` | `npm run db:generate` (commit the files it writes in `drizzle/`) |
| Check that new migrations only add | `npm run db:check-additive` (compares with `origin/main`; `-- <branch>` for another) |
| Apply migrations | `npm run db:migrate` (needs `DATABASE_URL`) |
| Fill the local database with test data | `npm run db:seed` (`lib/db/seeds/`; safe to run again, refuses a database that isn't local) |
| See emails the app sends locally | Run Mailpit (`mailpit`), then open http://localhost:8025. `npm run emails:preview` sends it one of each |

- Use **npm** only. Do not add a `yarn.lock` or `pnpm-lock.yaml`.
- Node 22 (matches CI). [GUESS: pin it with an `.nvmrc` / `engines` field.]

## 3. Definition of done

A change is done when:

1. `npm run lint` passes with zero errors **and zero warnings**. [GUESS on warnings]
2. `npm run build` passes (CI runs lint, and builds inside the Docker image, on every PR).
3. **The change has tests, and `npm test` and `npm run test:e2e` pass.** See §14 for which kinds of test a change needs.
4. The change was checked in the running app if it touches UI, and **the PR has screenshots of every changed screen** (see §15).
5. No `// @ts-ignore`, `eslint-disable`, or `any` was added to get there, unless the line has a comment saying why.
6. **The policy pages still tell the truth** (§18): if the change affects anything they describe, they are updated in the same PR.
7. New tables and columns have test data (§14).

### 3.1 Pragmatic checks before calling it done

These come from *The Pragmatic Programmer* (Hunt and Thomas). Answer each one for your diff; if one fails, fix it or say why in the PR's Additional Notes.

- **ETC (Easier To Change)**: is the code easier to change after this PR than before? If the next likely change (a new sport, a new payment state, Amharic text) would need edits in many places, it isn't done.
- **DRY**: every piece of knowledge (a rule, a constant, a type, a validation schema, a price calculation) has one source. No copy-pasted logic, no second hand-written copy of a type that could be derived (for example with `z.infer`, generated DB types or `ReturnType`). Duplicated *text* that happens to look alike but means different things is fine; duplicated *knowledge* is not.
- **Orthogonality**: changing one thing doesn't break an unrelated one. UI doesn't know about Chapa's API shape; payment code doesn't know about React; the map doesn't know how events are stored.
- **No broken windows**: you didn't leave behind dead code, commented-out code, stray `console.log`, `TODO`s without an issue/ticket number, or warnings. If you saw a broken window nearby and didn't fix it, note it in the PR.
- **No programming by coincidence**: you can explain why the code works, not just that it does. No "it passed when I added a `setTimeout`/`await`/`key`". Remove anything you added while debugging that you can't justify.
- **Crash early, fail loudly**: bad input and impossible states throw (or return a typed error) at the point they're found, instead of being swallowed or turned into a default that hides the bug. No empty `catch {}`.
- **Finish what you start**: whoever opens a resource closes it (DB transactions, file handles, listeners, timers, subscriptions, `AbortController`s). Every `useEffect` that subscribes also cleans up.
- **Good-enough, on purpose**: the PR meets the stated goal and the quality bar here, and doesn't gold-plate beyond it. Scope that was cut is listed in Additional Notes.
- **Tested in the code's own terms**: tests check behavior through the public interface, and the code was shaped to be easy to test (see §3.2, "Design to test").

### 3.2 Implementation rules

Follow these while writing the code, not only when reviewing it.

**Design for change**
- **ETC is the tie-breaker.** When two designs both work, pick the one that's easier to change later. When you can't tell, pick the one that's easier to replace.
- **DRY across layers, too.** Define a shape once (e.g. a Zod schema in `lib/`) and derive the form validation, the Server Action input type and the DB insert from it. Constants like ticket limits, currency and time zone live in one module.
- **Orthogonal modules.** Each module has one job and a small public surface. Talk to Chapa, the database, maps and email through a thin module in `lib/` so the rest of the app depends on our interface, not the vendor's (this is also what makes them swappable: **reversibility**, there are no final decisions).
- **Decouple.** Follow the Law of Demeter: call methods on what you were given, not on what it returns (`event.venue.owner.payoutAccount.id` is a smell). **Tell, don't ask**: ask an object/module to do the thing instead of pulling its data out and deciding for it. Avoid global mutable state.
- **Prefer composition and plain functions over inheritance.** Transform data in small, pure steps (input → validate → compute → persist → render) rather than mutating shared objects.
- **Configuration is data.** Values that differ by environment or that ops may change (URLs, fees, feature flags, limits) come from validated config/env, not from literals in code.

**Work in small, checked steps**
- **Don't outrun your headlights.** Make small changes and check each one (types, lint, tests, the running app) before stacking the next on top.
- **Tracer bullets for new features.** Get a thin version working end to end first (UI → Server Action → `lib/` → DB → back to UI) and then widen it, instead of finishing one layer in isolation.
- **Prototypes are thrown away.** If you spike something to learn, don't ship the spike; rewrite it to these standards, or mark it clearly and keep it out of `main`.
- **Refactor early, refactor often**, but in separate commits from behavior changes, and with tests green before and after.

**Make the code honest**
- **Design by contract.** State what a function expects and guarantees: typed inputs and outputs, validation at the boundary (§5), and `assert`-style checks for invariants that must never break (e.g. seats taken never exceed capacity, a paid ticket always has a verified `tx_ref`).
- **Assertive programming.** If you think "this can't happen", check it and throw with a clear message. Don't turn assertions off in production.
- **Crash early.** Don't continue with a half-valid state. In Server Actions, fail before any side effect (charge, insert, email) when input or auth is wrong.
- **Don't program by coincidence.** Read the docs for APIs you use (especially this Next.js version, see §16); don't rely on undocumented behavior or on ordering that happens to work.
- **Design to test.** Write the test, or at least know how you'll test it, before or while writing the code. Code that is hard to test is usually too coupled; fix the design, don't skip the test.
- **Name things for what they mean** in Meda's domain (event, reservation, ticket, organizer, venue), and rename when the meaning changes. A misleading name is a broken window.
- **Keep knowledge in plain text and in the repo.** Decisions that future changes depend on go in code comments that explain *why*, in this file, or in the PR, not only in chat.

## 4. Project structure [GUESS]

```
app/            routes only: page.tsx, layout.tsx, loading.tsx, error.tsx, route.ts
  (group)/      route groups for sections that share a layout
  _components/  components used by one route only (private folder)
components/     shared UI components
  ui/           small primitives (Button, Input, Card)
lib/            server and shared logic, data access, utilities
types/          shared types that don't belong to one module
public/         static assets
```

- Import with the `@/` alias (`@/components/...`), not long relative paths like `../../../`.
- Keep `app/` thin: pages fetch data and compose components; logic lives in `lib/`.
- **Layers inside `lib/`** (decided in `docs/adr/0001-separate-rules-from-data.md`): each area has a folder, `lib/<area>/`, split by what the code depends on:
  - `rules.ts`: pure TypeScript (validation, domain rules, types). No Drizzle, no `getDb()`, no Next. Unit-tested without a database; client components may import it.
  - `queries.ts`: data access. Takes `db: Database` (or a transaction `tx`) as its first argument and returns domain values. Tested against PGlite (`createTestDb()`).
  - `service.ts`: only for multi-step use cases (a transaction, several queries, emails, payments, notifications). Calls `getDb()`, opens transactions, reports errors. Pages and actions call it instead of ordering the steps themselves.
  - A rule that must also run in SQL keeps one TypeScript version in `rules.ts` and one SQL twin in `queries.ts`, with a test that they agree (example: `hasFinished` / `finishedSql`).
- **Transactions**: every `Database` supports `db.transaction(async (tx) => …)` (Postgres and the tests' PGlite). Pass `tx` into query functions; only services open transactions.
- **Public vs signed-in screens**: in-app screens live in `app/(app)/` and share its header. `proxy.ts` alone decides which need an account (`SIGNED_IN_ROUTES` vs `PUBLIC_ROUTES` in `lib/routes.ts`; `tests/routes.tests/proxy.test.ts` keeps them in step). Pages that need an account also check the session themselves and `redirect(SIGN_IN_PATH)`, because a session can expire after the proxy ran.

## 5. TypeScript

- `strict` stays on. No `any`; use `unknown` and narrow it.
- Prefer `type` over `interface` unless you need declaration merging. [GUESS]
- Export types that cross a module boundary; keep local ones local.
- Validate all external input (form data, search params, API bodies, env vars) at the boundary. [GUESS: with Zod]
- Use Next's generated route types (`PageProps<'/route'>`, `LayoutProps<'/'>`) for page and layout props.

## 6. React and Next.js

- **Server Components by default.** Add `"use client"` only when a component needs state, effects, browser APIs or event handlers, and push it as far down the tree as possible.
- Fetch data in Server Components or in `lib/` functions they call. No client-side fetching for initial page data.
- Mutations go through **Server Actions** (or `route.ts` handlers for external callers). Re-validate auth and input inside every action.
- **Backend errors are reported, never swallowed.** Wrap every Server Action, `route.ts` handler and risky `lib/` function in `withErrorReporting({ operation: "area.action" }, fn)` from `@/lib/errors`; where you catch an error and recover, call `reportError(error, { operation, userId, details })`. Each report is logged as JSON with an incident id and emailed to `ERROR_ALERT_EMAIL_TO` (see `.env.example`). Anything that slips through is caught by `onRequestError` in `instrumentation.ts`. Use `logger` from `@/lib/errors` instead of `console.*` in server code. Pass inputs in `details` freely: passwords, tokens and keys are redacted. The reporter also takes bound values out of failed queries (`hideQueryValues`) and searches (`?q=`) out of paths, so people's names and phone numbers stay out of logs and emails.
- **Email goes through `lib/email`.** Build a sender with `createEmailSender(readEmailProvider(), { from })` from `@/lib/email/email-provider`; never call Resend or Mailpit directly. `APP_ENV` picks the default: `local` sends every email to the Mailpit at `MAILPIT_URL` (default http://localhost:8025), so no real inbox is written to; `test` sends none; `production` uses Resend. `EMAIL_PROVIDER` (`mailpit`, `resend` or `none`) overrides that.
- **Every email is built with `renderEmail`** (`lib/email/layout.ts`, MED-66), which makes the HTML and the plain text from one list of blocks and escapes every value. Never write HTML for an email anywhere else. Builders are pure functions in an area's `emails.ts`, named `...Email`, and each version has a sample in `lib/email/samples.ts` (a test checks). `npm run emails:preview` sends them all to Mailpit: use it for a pull request's screenshots. Meda's name, logo and colours in emails come from `lib/email/theme.ts`.
- **Sign-in is Meda's own** (`lib/auth`, [ADR 0002](docs/adr/0002-own-sign-in.md)): Better Auth on our Postgres, called only from server code through `auth.api`, with no public `/api/auth` route. Read the visitor with `getSignedInSession`. Better Auth's own rate limits don't cover those calls, so an action that checks a password or code, or emails one, calls `checkLimit` first, or `countSignedOutTry` (`lib/auth/known-browser.ts`) when signed out, so guessing at an email never locks out its owner's own browser (MED-42). Every new password goes through `passwordProblem` (`lib/auth/password-rules.ts`, MED-46), which stays on the server with its list. Sign-up and reset codes go through `lib/email` (words in `lib/auth/emails.ts`). Only `proxy.ts` renews sessions, because pages can't set cookies.
- **An admin viewing Meda as someone changes nothing** (MED-50): every action a signed-in person can run calls `blockedWhileViewingAs()` right after it checks who is signed in. `tests/repo.tests/viewing-as-actions.test.ts` fails on a new action without it; the few exceptions are listed there with a reason.
- **An account works on a set number of devices** (MED-43, `DEVICE_LIMITS`). Every place where a password or code starts a session ends with `finishSignIn(token)` (`lib/devices/service.ts`), which signs out the device used longest ago and answers the page to go to. It never refuses the new sign-in, so a lost phone locks nobody out. Views by an admin don't count. Store only the rough name from `deviceFrom`, never the network address or the browser's full description.
- **The second step can't be walked around** (MED-44, `lib/auth/second-step.ts`): a code from an app after the password, which admins must have and partner owners may turn on. `create-auth.ts` refuses a session for such an account from any call not in `PASSES_SECOND_STEP`, so a new way to sign in is refused until it is added there with a reason. An emailed code must never start one, and a password reset leaves the second step on. The secrets are encrypted with `BETTER_AUTH_SECRET`: changing it means every second step must be reset.
- **Steps that move money or accounts need a recently typed password** (MED-45). A signed-in session alone is not enough. A host types it every time they save a bank account (`confirmPassword`). An admin action that refunds, decides a payout, starts paying a host at checkout, deletes an account or views as someone first asks `hasRecentPassword` (`lib/auth/recent-password.ts`, 15 minutes, per session) and otherwise returns with `?notice=password`; its screen shows `ConfirmPasswordForm`. Tell the person by email (`lib/auth/change-emails.ts`) when their password or bank account changed, and never put account details in it.
- **A replaced bank account waits 72 hours** (`BANK_CHANGE_HOLD_HOURS`, `lib/payouts/release.ts`). Code that sends a payout must skip rows whose `due_at` is still ahead: replacing the account moves it.
- **Record what matters for safety, without saying who from where** (MED-47, `lib/security-log`). A refusal through `lib/limits/service.ts` or `proxy.ts` records itself; anything else that refuses for trying too often calls `recordRefusal`. A new kind of change to an account's safety gets a kind in `lib/security-log/rules.ts`, a name in `copy.ts` and a call to `recordAccountEvent`, or `saveSecurityEvent` inside the change's own transaction. A record holds an account id at most, never an email or network address. Records go after 90 days, as the privacy page says.
- **Every action and route has a limit or a written reason** (MED-39). Call `refusedByLimit("name", { account: user.id })` (`lib/limits/service.ts`) after checking who is signed in and before the work; all the numbers are in `lib/limits/rules.ts`. Answer with `tooManyTriesMessage`, or `tooManyTriesResponse` (429 with `Retry-After`) from a route. `tests/repo.tests/limited-actions.test.ts` fails on a new action or route with neither. Public pages and routes are limited by address in `proxy.ts` (`PUBLIC_LIMITS`, `publicLimitFor`), counted in memory: that is right only while Meda runs as one copy. Never limit Chapa's signed webhook or scheduled jobs. A limit about one event counts by `accountEvent`, never by the event alone, or a stranger could use up its host's tries. Unpaid holds are counted inside `reserveSpots` (`countHold`), because only the transaction knows whether spots would be held.
- **`APP_ENV`** (`lib/app-env.ts`) is `local` (the default), `test` or `production` (the Docker image's default). Read it with `readAppEnv()` wherever behaviour depends on where Meda runs; never use `NODE_ENV` for that, because the production build also runs on laptops and in tests. The server doesn't start on an unknown value, or in production without `APP_URL`.
- **Ops emails.** `npm run build` emails whether it succeeded, with the end of the output when it failed. Every app start emails too, with the running commit (`APP_COMMIT`, a Docker build argument): in production that email is the sign a release is live. `APP_ENV=test` sends neither. Both go to `ERROR_ALERT_EMAIL_TO` through `notifyOwner` in `@/lib/notify-owner`, and a failed send is logged, never fatal. A notice to the owner is an `OwnerNotice` (`lib/email/owner-email.ts`, MED-73) that says whether something failed, needs a look or is for information, with a link to the admin screen; it goes out as plain text if the layout itself fails.
- With `cacheComponents` on, wrap dynamic parts in `<Suspense>` and use `"use cache"` deliberately; read the caching guide first.
- Give every route segment that loads data a `loading.tsx` or a `<Suspense>` fallback, and an `error.tsx` where failure is possible.
- Use `next/image` for images, `next/link` for internal links, `next/font` for fonts.
- Set `metadata` (or `generateMetadata`) on every page.
- One component per file; the file name matches the component. [GUESS]

## 7. Styling

- Tailwind utility classes only. No CSS modules, styled-components or inline `style` unless a value is truly dynamic.
- Design tokens (colors, fonts, spacing) live in `app/globals.css` under `@theme`. Don't hard-code hex values in components.
- `pitch` is a background green. For words that say something went well ("Paid", "Verified"), use `text-good`, which stays readable in dark mode; `tests/repo.tests/colors.test.ts` checks the text colors in both modes.
- **Color roles** (MED-94): clay is for the one main action on a screen, and for errors, warnings and money still owed. Second buttons are neutral (`actionClassName("quiet")`), links are ink with an underline, and the current tab or choice is dark (`bg-ink text-paper`). Removing or cancelling is never clay, sits away from the main action and asks first.
- **Shared pieces of a screen** (MED-94), in `components/ui`: a partner screen opens with its answer, in at most one `LeadCard`. Every list uses `ListRow`: a name, one muted line, one number; one that goes by date puts them under a heading per day with `DayGroups` (MED-96), so no row repeats its date. What removes a row's subject sits inside the opened row (`opens`). A long screen is a short menu of `MenuSection` lines, each with its name and how it stands, closed until pressed; the event screen (MED-95) is one, for hosts and partners alike. `ActionDock` holds the main button and at most one quiet one; on phones it stays above the tab bar, and `--dock` in `app/globals.css` makes room for it.
- **Finding and joining come first** (MED-97, MED-98): guest pages open with events and people, never with settings, counts of zero or a sentence that explains the obvious. An event is a picture and a line (`EventLine`, `PictureRow`, `EventThumb`); one without a cover gets `CoverArt`, a drawing of its category. An empty list is an `EmptyState`: an icon, a warm line and what to do next.
- **A phone's way around** (MED-97): the bottom `TabBar` has Explore, My events, Groups and Profile, so the header there keeps only the logo, language and notifications. `--tab-bar` in `app/globals.css` makes room for it, and `ActionDock` sits above it. Wider screens keep the header's search and account menu.
- **Choices that would crowd a screen** go in a `Sheet` (a native popover: from the bottom on phones, a dialog on a computer) behind one button that says how many are on. Inside it, `ChoiceChips` for a few choices and a `select` for many.
- **The city** someone browses in (`lib/events/cities.ts`) is kept in the `meda_city` cookie. A link's own `?city=` wins, and an empty result always offers all of Ethiopia.
- **Fields** share `FIELD` (`app/auth/_components/field-styles.ts`), with its border, focus, error and disabled looks. Passwords use `PasswordInput`, which can show what was typed.
- **Admin lists** (MED-99) are `ListRow`s that share `onlyOneOf`, so one opens at a time and a screen never shows two main buttons. What can't be undone sits under `AskFirst`. `/admin` opens with what waits for an answer (`lib/admin/waiting.ts`); a new queue goes there too.
- Text links use `TEXT_LINK` or, on a line of their own, `LONE_LINK` (`components/ui/link-styles.ts`). Anything else you press that is shorter than 44px and stands alone gets the `tap-area` utility.
- The font files hold only the weights, widths and letters Meda draws (`app/fonts/README.md`). A new heading weight or language name needs them regenerated, and `tests/browser.tests/fonts.spec.ts` holds the page to its font budget.
- Build mobile first; support dark mode. [GUESS]
- **The logo** (MED-90) is `Brand` in `components/ui/brand.tsx`: the mark and Meda's name, sized by the text around them, green on paper and cream in dark mode, with one person in clay. Crowded headers pass `compact`, which shows the mark alone on phones. Use it wherever the name stands for Meda, never the word alone. `app/icon.svg` draws the same shapes (a test compares them); `app/favicon.ico`, `app/apple-icon.png` and `public/app-icon-*.png` are pictures of it, so make them again if the logo changes.
- Merge conditional classes with a helper (`cn()` in `lib/utils.ts`). [GUESS: clsx + tailwind-merge]

## 8. Frontend design: use the design-taste-frontend skill

All frontend work (new pages, components, layouts, redesigns, visual fixes) **must** go through the `design-taste-frontend` skill in `.agents/skills/design-taste-frontend/`. Load it and follow it before writing UI code, not after.

- Read `.agents/skills/design-taste-frontend/SKILL.md` first, then the reference guides it names.
- Pick the skill's `kind` by surface: `site` for public marketing pages, `dashboard` for in-app screens (event lists, map, booking, organizer tools). Most of Meda is `dashboard`. [GUESS]
- Messages about what the person just did are toasts, not inline text (see §17, "Messages and toasts").
- Run the skill's checks (`scripts/look.mjs`) on the changed screens, at phone and desktop sizes, and fix what they flag before calling the work done.
- The skill is vendored from `Leonxlnx/taste-skill` and pinned in `skills-lock.json`. Don't edit files inside `.agents/skills/`; update the skill with the skills CLI instead so the lock hash stays right. The folder is excluded from ESLint (`eslint.config.mjs`), so CI doesn't lint it.
- Where the skill's output and this file disagree, the skill decides the look (layout, type, color, spacing, motion) and this file decides the code (Tailwind classes, Server/Client Components, folder layout). Turn the skill's colors, fonts and spacing into tokens in `app/globals.css` (`@theme`) rather than copying its standalone CSS files into the app. [GUESS: confirm this split]

## 9. Naming [GUESS]

- Files and folders: `kebab-case` (`user-menu.tsx`). Components: `PascalCase` (`UserMenu`).
- Functions and variables: `camelCase`. Constants: `UPPER_SNAKE_CASE`.
- Hooks start with `use`; Server Actions end with `Action` (`createPostAction`).
- Boolean names read as questions: `isOpen`, `hasAccess`.

## 10. Domain rules

- **Payments (Chapa)**: all Chapa calls happen on the server; the secret key never reaches the client. A ticket or reservation counts as paid only after the server verifies the transaction with Chapa (verify endpoint or a signed webhook), never because the browser came back to a success URL. Every payment has a unique `tx_ref` stored before checkout starts, and handling the same webhook twice must be safe (idempotent).
- **Money**: amounts are in ETB, stored as integer santim and formatted only for display (§17).
- **Capacity**: booking a reservation or ticket must check and take a seat in one database transaction so two people can't get the last spot.
- **Time**: store times in UTC; show them in `Africa/Addis_Ababa` (EAT, UTC+3) unless the user picks another zone. Dates are Gregorian; the partner calendar also shows the Ethiopian date in small text (`formatEthiopianDay`, MED-56).
- **Lists and maps**: event lists come from the server a part at a time (never load all events to the client): pages, or batches on the scrolling event grid (§17). Map views only ask for events inside the visible area.
- **Language**: Meda speaks English and Amharic (issue #35; owner chose a cookie and a typed dictionary, no i18n library). Every user-facing word lives in a `lib/*-copy.ts` file that exports `defineCopies(en, am)`; screens look words up with the reader's locale, never hard-code them. Dates stay Gregorian in Addis Ababa time.
- **Phones**: assume mobile devices and slow connections. Keep client JavaScript small and pages usable on 3G.

## 11. Accessibility

- Use semantic HTML (`button` for actions, `a`/`Link` for navigation).
- Every input has a label; every meaningful image has `alt` text.
- Everything works with the keyboard and has a visible focus style.

## 12. Security and secrets

- Never commit `.env*` files or secrets. Document new env vars in `.env.example`. [GUESS]
- A setting reaches the browser only as a prop a server component passes on purpose (§17); never pass a secret.
- Server-only modules import `server-only` so they can't be bundled into client code.
- Every page is sent with the headers in `lib/security-headers.ts` (`docs/adr/0003-browser-protections.md`). A new outside script, frame, font or browser feature is blocked until it is added there; `tests/browser.tests/security-headers.spec.ts` fails when a main screen asks for something blocked.
- The repository is public. Describe a weakness that isn't fixed yet in Linear, not in a GitHub issue, pull request or commit message.

## 13. Dependencies

- Ask before adding a dependency. Prefer the platform, React or Next built-ins first.
- Pin exact versions for `next`, `react` and Tailwind (as now); don't upgrade them in a feature PR.
- CI's "Packages" job fails when a package the live app uses has a high or critical known hole. Fix it by upgrading that package in a PR of its own; never lower the level or skip the job. `.github/dependabot.yml` lets Dependabot open PRs for security fixes only, not for every new version.

## 14. Testing

**Everything needs tests.** A PR that adds or changes behavior without tests is not done (§3). Pick the kinds that fit the change; most changes need more than one.

| Kind | Tool | Where | Use it for |
| --- | --- | --- | --- |
| Unit | Vitest | `rules.tests/`, `lib.tests/` | Pure logic in `lib/`: formatting, money, time zones, validation, capacity rules. Every exported function in `lib/` has unit tests. |
| Integration | Vitest, with a test database or Testing Library (jsdom) | `queries.tests/`, `services.tests/`, `actions.tests/`, `routes.tests/`, `screens.tests/` | Queries and services against a real schema, actions and handlers called directly, or a component or page rendered with its real children: what the user sees, what happens on click, links that point somewhere real. Query by role and name, not by class or DOM shape. |
| End-to-end | Playwright | `browser.tests/*.spec.ts` | Each user flow (find an event, book, pay, create an event) in a real browser against the production build, at desktop and phone sizes (both Playwright projects run every spec). |

**All tests live in `tests/`, one folder per layer** (owner's rule, December 27, 2026, MED-75), never beside the code. The layers are those of `docs/adr/0001-separate-rules-from-data.md`:

| Folder in `tests/` | What it tests |
| --- | --- |
| `rules.tests/` | pure rules, forms and the words of emails: no database |
| `queries.tests/` | database reads and writes |
| `services.tests/` | work with several steps: transactions, payments, sending emails, sign-in |
| `actions.tests/` | Server Actions |
| `routes.tests/` | `route.ts` handlers and `proxy.ts` |
| `screens.tests/` | pages and components |
| `lib.tests/` | helpers that belong to no area, and wrappers around vendors |
| `repo.tests/` | checks on the whole codebase, its settings and its seeds |
| `browser.tests/` | Playwright |
| `support/` | what tests share, such as the test database; `support/browser/` for Playwright |

- Name a file after its area, then the part: `lib/bookings/rules.ts` is tested in `rules.tests/bookings.test.ts`, `lib/bookings/hand-form.ts` in `rules.tests/bookings-hand-form.test.ts`. No folders inside a layer. `tests/repo.tests/test-files.test.ts` fails on a test anywhere else.
- A bug fix starts with a test that fails without the fix.
- Test behavior through the public interface; don't assert on internal state or Tailwind classes.
- Use a fixed clock and fixed sample data; tests must not depend on today's date, the machine's time zone or the network.
- End-to-end tests that need data seed it themselves with `openTestDatabase()` from `tests/support/browser/database.ts`, and sign in with `signInAs` from `tests/support/browser/session.ts` using a user id unique to the test, so tests running in parallel (and on both projects) never see each other's rows.
- **A feature that adds a table or a column adds test data for it in the same PR** (owner's rule, December 22, 2026), in the matching file of `lib/db/seeds/`, or a new file listed in its `index.ts`. `tests/repo.tests/seeds.test.ts` fails when a table has no rows, a column has no value or only its default, or an allowed value never appears. A new state (a paused partner, a new payment status) gets a row someone can open and look at.
- Server Actions and `route.ts` handlers get integration tests that call them directly; Chapa and other vendors are faked at the thin `lib/` module that wraps them (§3.2), never called for real in tests.
- No skipped (`.skip`, `.only`) or flaky tests on `main`. If a test is flaky, fix it or remove it in the same PR and say why.
- CI (`.github/workflows/ci.yml`) runs on every PR, `main` and `release` with **one job per concern** (owner's rule, December 22, 2026): lint, unit and integration tests, names of the old hosts, known holes in packages, migrations that only add, migrations and seeds against a real Postgres, the Docker image build, the image check, and the e2e tests against that image. A new kind of check gets its own job, not another step in an existing one. Locally, Playwright needs a browser: `npx playwright install chromium` once, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to a Chromium you already have.

## 15. Git and pull requests

- Branch from `main`; never push to `main` directly.
- Users see the `release` branch, not `main`. It changes only through a release, an urgent fix or an undo, and each needs the owner's yes: follow `docs/releasing.md`.
- Use the exact `gitBranchName` returned by Linear for the issue being implemented. This replaces the former ENG numbering scheme (owner instruction, December 22, 2026).
- PR titles begin with the Linear issue identifier, e.g. `MED-6: Persist admin identity`.
- Assign all new issues to Johannes Bekele (Linear user `dff1645e-70ae-4ccd-89bd-ae510bf0c223`) and set him as project lead. Keep issue statuses current: In Progress when work starts, In Review when a verified PR is open, Done after accepted/merged delivery. Record validation gaps in Linear.
- Update this file as implementation decisions change; keep durable architecture and operating instructions here and detailed contracts in `docs/`.
- Commit messages follow Conventional Commits: `feat:`, `fix:`, `chore:`, `refactor:`, `docs:`. [GUESS]
- Keep PRs small and focused on one change.
- **Every PR description uses these sections**, in this order (the template is `.github/pull_request_template.md`):
  - `### Problem`: what is wrong or missing today, and why it matters.
  - `### Goal`: what should be true once this PR is merged.
  - `### Changes`: what was changed, grouped by area, as a short list.
  - `### Testing`: how it was checked (commands run, screens checked, sizes) and the results.
  - `### Additional Notes`: follow-ups, risks, open questions. Write "None" if there are none.
  - `### Screenshots` (optional section, always last): **required whenever the PR changes anything a user can see** (pages, components, styles, copy). Show every changed screen at phone (390px wide) and desktop (1440px wide), and before/after when changing an existing screen. Drag the images into the PR description so GitHub hosts them; if you can't upload (for example as an agent), commit them under `docs/screenshots/<linear-issue-id>/` on the branch and link them. Delete the section only when the PR has no visible change.
- CI must be green before merge.

## 16. Rules for AI agents

- Read the relevant Next.js guide (see the block below) before writing Next.js code; this version differs from training data.
- For any frontend change, load the `design-taste-frontend` skill first (see §8).
- Don't change config files (`next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, CI) unless the task asks for it.
- Don't delete or rewrite code unrelated to the task.
- Ask before adding dependencies, changing the folder structure, or anything that can't be undone.
- Leave the Next.js-managed blocks below as they are; `next dev` rewrites them.
- Before opening a PR, check it against the policy pages (§18) and update them in the same PR.

## 17. Patterns we've settled on (project memory)

Agents start without memory of earlier work. These are the decisions and traps found while building Meda; follow them unless a PR changes them here.

**Data and time**
- Money is integer santim everywhere (`priceSantim`, `amountSantim`); format only for display.
- A server component or loader that reads the clock during prerender calls `await io()` (or reads a request API) before `new Date()`, or `cacheComponents` fails the build.
- In Drizzle subqueries, qualify columns by hand with an alias (`b`, `mine`, `m`): Drizzle doesn't qualify columns in raw `sql` fragments, and an unqualified `event_id` silently binds to the outer table.
- Migrations: never edit one that is on `main`. `0000_start.sql` replaced the first 55 (MED-29, a one-time exception). It keeps the date of the last of them in `drizzle/meta/_journal.json`, so databases that have them all skip it: never change that date. Editing an unmerged one means patching its SQL **and** its snapshot JSON (plus later snapshots), then `npx drizzle-kit generate --name check` must say "No schema changes". Every new user-keyed table is added to `deleteAccountData` in `lib/account/queries.ts` so account deletion removes it.
- `scripts/migrate.mjs` applies migrations everywhere: `npm run db:migrate`, and the container before its server starts, one at a time under a lock. The old version keeps serving while a new one migrates, so every migration must work with both.
- **Migrations only add** (owner's rule, December 27, 2026, MED-92): never drop, rename or change the type of a table or column, delete rows, or take out a value a check allows. `npm run db:check-additive` (Squawk plus `scripts/check-migrations.ts`, a CI job of its own) fails on those, and no comment gets past it. Something no longer needed becomes **obsolete**: in `lib/db/schema.ts` its key gets the prefix `obsolete` and its database name stays (`obsoleteKind: text("kind")`), with a comment saying since when and what replaced it. Everything that still uses it then stops compiling; remove those uses. Steps in `docs/releasing.md`.
- One image runs in every environment, so nothing may read a setting at build time: no `NEXT_PUBLIC_` variables. A server component reads the setting and passes it down as a prop (`mapTiles()`), under something that makes the screen render per request.
- Account deletion never leaves a group unrun: a group the person organized alone passes to its longest-standing member.
- Account deletion first cancels the person's live, not-checked-in bookings on events that haven't started (issue #88), with those events locked in id order before the groups, so paid ones become `refund_due`; `deleteAccountData` returns their tx_refs and both callers (Settings, admin) alert the owner with `reportRefundsOwed`.

**Bookings and payments**
- A booking is *live* when it is `confirmed`, or `pending` with a hold that hasn't expired (`isLiveBooking` / `liveBookingSql`). Capacity counts live bookings only.
- Lapsed holds free their spots the moment they lapse (they stop being live). The scheduled job `/api/cron/end-lapsed-holds` (`lib/bookings/expire.ts`, issue #64) then marks them `cancelled` and sends `hold_expired`, one event per transaction with the event row locked first. Scheduled routes check `isCronRequest` (`lib/cron/auth.ts`, `CRON_SECRET`) and are called by GitHub Actions (`.github/workflows/end-lapsed-holds.yml`, every 5 minutes).
- Booking, cancelling, settling a payment, account deletion and payout review all lock the event row first (`for update`), then the booking or payment. A path that also locks groups locks them before events (deleting a group updates its events). A path that locks several events locks every event it will write in one statement, in id order (account deletion includes its groups' events). Same order everywhere, or two of them can deadlock or overbook; `tests/services.tests/payments-lock-order.test.ts` checks the order (PGlite can't race transactions), using `createTestDb({ onQuery })`.
- Payment settlement (`settlePaidBooking`) owes the money back (`refund_due`, plus an owner alert) instead of confirming when: the booking is already paid by another payment, the charged spots (`payments.spots`) differ from the booking's, the spots no longer fit, or the event has started. It always rechecks capacity, even for a booking that still looks held.
- Refunds (issue #58): admins (`users.role`, `lib/admin/access.ts`) see `refund_due` payments at `/admin/refunds` and refund them through Chapa's refund API, which names the payment by Chapa's own reference (`payments.chapa_reference`), not our tx_ref (`refund_pending` until Chapa says `refunded`; `reversed` makes it owed again) or mark one refunded by hand. Each refund change locks the payment row. A Chapa refund is saved as an attempt (`refund_pending`, no Chapa refund id) before Chapa is called, so a lost answer is never forgotten; only a clear 4xx refusal puts it back to owed, and an unconfirmed attempt is retried with the same reference (`refundReference(id, refund_requested_at)`) so Chapa can't refund twice. Non-admins, signed out too, get a 404, not a sign-in or forbidden page: admin screens live in `ADMIN_ROUTES`, outside the proxy matcher.
- Host payouts (issue #59): owner chose Chapa split payments with a Meda fee (`MEDA_FEE_PERCENT`, `lib/payouts/rules.ts`). A host's bank account becomes a Chapa subaccount (`host_payout_accounts`; only the last four digits are kept). Owner's hybrid model (anti-fraud, #82/#83): only hosts an admin approved for split payouts (`split_approved_at`) get the subaccount and fee named on checkout; everyone else's money stays with Meda and is paid out after the event (#82). Adding a new account clears the approval. Each payment stores `payout_subaccount_id` (null when Meda holds it) and `meda_fee_santim` at checkout time.
- Held payouts (issue #82): `/api/cron/decide-payouts` (hourly, `lib/payouts/decide.ts`) records one `host_payouts` row per event once Meda decides: `due` (`MEDA_PAYOUT_DELAY_HOURS` after the event ends, enough paid spots checked in), `review` (fewer than `MEDA_PAYOUT_MIN_CHECK_IN_PERCENT`, or a banned host; admins release or stop at `/admin/payouts`; stopping marks the event's held payments `refund_due`, since an ended event can't be cancelled), or `cancelled` (the event was cancelled: the money is the guests' refunds, never the host's). Rules are pure in `lib/payouts/release.ts`; the manage screen shows the stage with `hostPayoutStage`. Sending the money is a separate step.
- Selling paid tickets (issue #83): `checkHostCanSell` (`lib/hosts/check.ts`) runs inside the publish/edit transaction under a per-host advisory lock. Paid events need a payout account whose name matches the host's (`namesMatch`); hosts without split approval or an admin-lifted limit (`host_limits`) are capped across open paid events (not cancelled, no `host_payouts` row) by `MEDA_NEW_HOST_*`, growing by `MEDA_HOST_CAP_GROWTH` per paid-out event. Edits are only checked when they add spots or raise the price. Admins change both on `/admin` (`changeHostSelling`); split approval names the Chapa subaccount the admin saw.
- Reported events (issue #85): `reportEvent` (`lib/reports/service.ts`) records one `event_reports` row per person per event under the event lock, rate-limited by `MEDA_REPORTS_PER_DAY`. Only reports from people with a confirmed booking (`reporter_booked`) count: at `MEDA_REPORT_PAUSE_THRESHOLD` open ones it sets `events.sales_paused_at` once, which `decideBooking` and `startCheckout` refuse, `settlePaidBooking` turns into `refund_due`, and `decidePayout` sends to review (`reported`). The host gets `sales_paused` (never who reported); admins dismiss at `/admin/reports` (clears the pause, `sales_resumed`, logged) or remove the event from `/admin`. Account deletion keeps reports without the reporter.
- Red-flag review (issue #86): the checks are pure in `lib/review/rules.ts` (`listingFlags`, `editFlags`, `MEDA_REVIEW_*`); `reviewNewEvents`/`reviewEventEdit` (`lib/review/check.ts`) run inside the publish/edit transaction after the row is written and set `events.review_held_at` + `review_flags` (host gets `event_in_review` once, owner emailed after commit). A held event is out of every public list (`isNull(events.reviewHeldAt)` next to the members-only and ban filters) and is refused like a sales pause (`in-review` in `decideBooking`/`startCheckout`, `refund_due` in `settlePaidBooking`, `in-review` payout review). Split-approved hosts skip the listing checks; a move after a guest paid is checked for everyone. Admins clear at `/admin/reviews` (`clear_review`, `event_review_cleared`) or remove the event from `/admin`.
- Host terms and buyer guarantee (issue #87): a paid event needs the current host terms (`HOST_TERMS_VERSION` in `lib/hosts/terms.ts`, accepted in Settings, stored on `user_profiles.host_terms_version`/`_accepted_at`); `decidePaidEvent` refuses with `needs-host-terms` before the payout-account checks. Bump the version whenever the Terms page's `host-terms` section changes what hosts agree to. The Buyer guarantee page (`lib/legal/buyer-guarantee.ts`) promises a refund review for any open report from a guest who booked, so `decidePayout` sends such payouts to review (`openBookedReports`); keep that page and the payout rules in step.
- Host messages (issue #60): `postHostMessage` saves the note (`host_messages`) and notifies (`host_message`) everyone holding spots under the event lock; email goes on top. The event page shows the latest three to the host and to guests with a live booking only.
- Rules that refuse an action (`decideBooking`, `decideCancel`, `decideCheckIn`, group `decide*`) return a reason string that maps to copy, never throw.
- A "first time" result (first check-in, first join) comes from the conditional update's `returning`, not from a read before it, so two requests at once can't both win.
- Verified groups (issue #79): `groups.verified_at`/`verified_by`, set only by admins at `/admin/groups` (`setGroupVerified`). A real rename (not just case or outer spaces) clears both in `editGroup`. Show the badge with `VerifiedBadge`; use `variant="inline"` inside links, where a button isn't allowed.
- Partners (MED-17): `organizations` are pitches and organizations with a deal, set up only by admins at `/admin/partners`; organizer tools beyond today's pages are for them, not for regular accounts (owner decision, December 22, 2026). The deal is a flat fee per month or year paid outside Meda; admins move `paid_until` by hand and every change writes `admin_actions`. Rules are pure in `lib/organizations/rules.ts`, the transactions are in `changes.ts` and always lock the organization row before its invites and members. Changes carry the `updatedAt` the admin saw and are refused if it moved. An account belongs to one partner at most (`organization_members.user_id` is the key). Invites (`/partner-invite/<code>`, public) keep only a hash of the code and need a confirmed account with the invited address, created after the invite (`decideInvite`); accepting deletes the invite. Adding, inviting and accepting are behind the `partner_workspace` flag.
- Partner workspace (MED-18): partner accounts work in `app/(partner)/partner` and never see the regular pages, whose layouts call `sendPartnersToWorkspace`; put that in the layout of any new page for regular accounts. An event with `events.organization_id` belongs to the partner. `runsEvent` in `lib/events/rules.ts`, with the actor from `loadEventActor`, is the only rule for who manages an event, and takes the permission it needs (MED-64): never compare `organizerId` to decide access. The partner's owner is the `organizerId`, because they are paid. Every workspace screen starts with `requireWorkspace` (404 for regular accounts), and changes check the membership again in their transaction, holding the partner's row until they finish (`lockWorkspace`, or `lockEventActor` before locking an event). A paused partner can't add events and takes no new bookings; everything else keeps working. The deal and the payout account are for the owner only. The flag stops new partners and invites, not partners who already joined.
- Event visibility (MED-19): `events.visibility` is `private`, `link` or `public`. Only a partner's event can be anything but public (a database check holds it), and it starts private. `canOpenEvent` in `lib/events/rules.ts`, loaded with `loadCanOpenEvent`, decides who opens the event page and its metadata; `canOpenEventSql` is its twin for lists such as notifications; every public list goes through `publiclyListedSql` in `lib/events/queries.ts`. Outsiders get "not found" from `decideBooking` and `decideReport` too, never a reason that shows the event exists. Give any new way to reach an event the same check.
- Public side (MED-59): browsing, event and host pages, open sign-up and events by regular accounts are behind the `public_marketplace` flag, off during the venue beta (owner decision, December 23, 2026). Ask `lib/public-side.ts`: a page starts with `requirePublicSide`, a route with `refuseOutsidePublicSide`, and links to them show only when `canUsePublicSide` (true for admins, who preview it). While it's off, `asShownNow` (`lib/events/shown-now.ts`) makes every event count as private, so the rules for private events decide everything; `loadEventDetails` and `lockEventForBooking` already apply it, and `canOpenEventSql` has the same check. Never save what it returns. Sign-up asks `maySignUp` (`lib/auth/sign-up-access.ts`). The landing page is prerendered, so `proxy.ts` holds it back.
- Bookings by hand (MED-34): a booking belongs to an account (`bookings.user_id`) or to one of a partner's own guests (`bookings.contact_id`, `organization_contacts`), never both (a database check holds it). So `user_id` can be null: join with `guestNameSql` for a name, pass rows through `accountIds` before notifying or emailing, and never compare `user_id` with `<>`, which drops null rows. `lib/bookings/by-hand.ts` makes the changes, `hand-rules.ts` decides them: until the event ends, capacity as the only limit, confirmed at once. Anything that proves money or attendance to Meda (payout checks, paid guests in review) counts only bookings with an account. One phone number is one guest per partner (`parsePhone`).
- Direct payments (MED-35): `events.payment` is `online` (Chapa) or `direct` (guests pay the partner). Only a partner's event with a price can be `direct`; a database check holds it, and it can't change once people booked or went to pay on Meda (`payments` rows: Chapa can confirm late), or while a direct payment isn't undone (it counts again if the guest books again). Ask `onlinePriceSantim(event)`, not `price_santim`, in anything that guards money Meda handles (Chapa on or off, selling caps, red flags): it is 0 for a direct event. What a partner's team recorded is in `direct_payments`, never in `payments`, so payouts, fees and refunds don't see it. `lib/payments/direct.ts` records and undoes it; an undone row stays, a row outlives its booking when the guest deletes their account (`listPaymentsWithoutBooking`), and a booking can be paid in parts (MED-62), never above its price in all, so never join `direct_payments` to bookings: use the subqueries in `lib/payments/direct-sql.ts`. `dueToPartnerSantim` says what a booking owes the partner, which includes guests added by hand on an online event.
- Guest list (MED-36): `lib/organizations/guest-queries.ts` groups a partner's bookings by account or contact. It counts cancelled bookings as history, but never a hold that ran out. A no-show needs someone else checked in at the same event, because a team that didn't check anyone in can't tell who stayed away. Money is `bookingPaidSantimSql`: paid through Chapa plus what the partner recorded, not refunded or undone. Erasing a contact (`eraseContact`) blanks the row and keeps it for its bookings, so `organization_contacts.name` can be null, always with every other detail (a database check holds it); any new detail about a contact must be erased there and added to that check. Leave a guest's name and phone out of logs, error details and page titles.
- Recurring events (MED-53): `event_series` holds a partner's pattern and details, and every date is a row in `events` with `series_id` and `series_date` (unique together), so everything that works on an event works on a date. `seriesDates` in `lib/series/rules.ts` is the only place that turns a pattern into dates, 12 weeks ahead; `seriesEvent` turns a date into an event. `series_date` is the planned day and never changes, even when that date is moved. `hostEvent` with `repeats` publishes them all in one transaction: selling caps count every date together, and red flags are checked once for all of them. New series are behind the `recurring_events` flag; dates already made don't depend on it.
- Changing later dates of a series (MED-54): `lib/series/change.ts` changes or cancels a date and every later one in one transaction, all or nothing, locking the partner, then the series, then its dates in id order in one statement. Anything new that adds or changes dates of a series takes the series lock too. New details are saved on the series and its dates. New days end the series the day before and start another one from that date; dates that still fit move to it, so a cancelled one can't come back. Unbooked dates that don't fit are removed. A date after its series' `ends_on` is left over (`isLeftOver`): booked, or changed on its own, and changed only by itself from then on. `events.series_edited_at` marks a date changed on its own, which later-dates edits skip but later-dates cancels don't. Each guest gets one notification and one email however many of their dates changed.
- Keeping series filled (MED-55): `/api/cron/extend-series` (daily, `lib/series/extend.ts`) adds the dates that came within 12 weeks, one transaction per series, locking the partner, then the series. A date is missing only when no row has its `series_date`, so never delete a cancelled date: the job would bring it back. A paused partner gets none. Neither does one without an owner or with a banned one. Dates a new host's caps don't allow wait for a later run. Public lists of mixed events wrap their conditions in `onePerSeriesSql` (`lib/events/queries.ts`), which shows the soonest date of each series that matches them; paging stays outside it. The event page links to the other public dates (`listOtherDates`).
- Partner calendar (MED-56): `/partner` shows a month (`?month=`) or a week (`?week=`, any of its days). Days and weeks are strings like "2026-12-23" in Addis Ababa time, worked out in `lib/organizations/calendar.ts`. `lib/organizations/week-grid.ts` places the week's events, side by side where they overlap. A day loads only its first events (`CALENDAR_DAY_EVENTS`) and links to the rest. Without any of these it opens on today (MED-95): what is on now or next (`findNextUp`), the rest of the day, then what is left to set up. Phones list the day and its free hours; the board with a column per pitch is for wide screens.
- Partner event records (MED-57): `EventsFilter` in `lib/organizations/event-filter.ts` is read from the address and written back by `eventsHref`, and the list, its pages and the CSV at `/partner/events/export` all use it, so a new filter goes there once. The export has every matching event, never guests, and what an event took only for those who see the reports. Anything written to a CSV goes through `toCsv` (`lib/csv.ts`), which keeps typed text from running as a formula. `event_notes` holds the team's note about an event in a table of its own, so no query that reads `events` for guests carries it; a save names the version it started from and is refused if a colleague changed it. A series date with a note is cancelled, not removed, when it no longer fits.
- Partner pitches (MED-58): `organization_spaces` lists a partner's pitches and rooms, `events.space_id` and `event_series.space_id` put events on one, and foreign keys with the partner's id keep it the partner's own. Two events that go ahead never overlap on a pitch. Whatever adds or moves a partner's event calls `checkSpaceFree` (`lib/organizations/spaces.ts`) in its transaction, after every other lock and before it writes: it holds the pitch's row, so two people saving at once take turns. A pitch is retired, never deleted, and only once nothing is coming up on it; changes to the list lock the partner for update, so no event is being placed meanwhile. The daily job skips a series date whose pitch is taken and tries again the next day; the series' list says which (`listBlockedDates`).
- Pitch hours, rates and closures (MED-60): the owner sets them at `/partner/settings/pitches/<id>` (`lib/organizations/space-setup.ts`). `space_hours` has one stretch per weekday (Monday is 1) in minutes after midnight, up to 1440; a missing day is closed, and a pitch without any row has no hours set, which isn't the same. Hours don't refuse anything. A row in `space_closures` does: `listClashes` counts it like an event, so nothing overlaps it, and one can't be added over an event or another closure. `organizations` holds where the venue is (area and pin, all or none); until the owner saves it, `findVenuePlace` suggests the latest event's.
- Pitch bookings (MED-61): one guest booking a whole pitch is a private event with `events.is_rental` and one booking, for one spot at the whole price (`lib/bookings/rentals.ts`; a check on the table keeps that shape). It is made, moved, repriced and cancelled there only: `lockHostedEvent`, `loadManageView` and the bookings by hand refuse it, and it has its own screen at the same `/partner/events/<id>`. Payments are the same as for any booking. Rentals are left out of the Events list, its export and the host card's count, so a new query over a partner's events has to choose. `title` is a fixed English name: show `eventName` (who has it) to the team or `slotName`. `/partner?day=` is one day of every pitch (`lib/organizations/day-board.ts` works out the free hours), and a free hour opens `/partner/bookings/new` filled in. Opening hours decide what is offered there, never what is refused.
- Partner money (MED-62): the screen opens with what is left over (MED-96). `money_entries` is what a partner spent and what it earned outside its bookings (`lib/money`). What guests paid is never copied there: `bookingIncomeSantim` counts it from their payments by the day they paid, so pitch rental isn't an income category. An entry has a `day` in Addis Ababa and is removed, never edited, and its row stays. Call the result what is left over or an estimate, never a profit.
- Partner reports (MED-63): `/partner/reports`, for those with `seeReports`. `lib/partner-reports/queries.ts` reads the bookings and events of the days, `rules.ts` works out every figure from those rows, and the page and its CSVs (`/partner/reports/export?what=`) share them, so a number is defined once. What was booked and is owed goes by the day of the game; what was paid and spent goes by the day it was paid. How full a pitch is (`pitchUse`) counts only opening hours without closures, from the day it was added, and leaves out pitches without hours. Money and reports are one tab in the menu, because a phone has room for six. Totals use `formatTotal`: `formatEtb` calls 0 "Free".
- Partner roles (MED-64): an owner gives each person on the staff a role, manager, receptionist or accountant (`organization_members.role`), and lets a manager see the reports or not (`sees_reports`). `may(access, permission)` in `lib/organizations/rules.ts` is the only rule for what a role includes: never compare roles in a screen or a change. Screens call `requireWorkspace(permission)`, which gives a 404, and changes ask again under `lockWorkspace` or `lockEventActor`, so a new role counts from the next click. Every total is `seeReports`, wherever it shows. The accountant has no calendar, so `/partner` sends them to the reports. `isOwnEvent` is for what holds for the whole team whatever the role, such as not booking their own event.
- The way in from a partner invite (MED-85): the invite, sign-up and code screens show the same three steps, `InviteSteps`. `loadInviteOnTheWay` finds the invite from the page to return to (`?next=`, then the return cookie), only to name the partner and fill in the address: `maySignUp` and `acceptInvite` still decide.
- Setup progress for admins (MED-86): `/admin/partners` and a partner's page say where its owner is, from the pure `setupProgress` over the same `Setup` as the wizard (`findSetups`). Only steps and dates: never a partner's guests, bookings or money.
- Empty partner screens (MED-83): a workspace screen with nothing to show asks `loadFirstThing(workspace, screen)`. While the partner never had anything of that kind it answers with one thing to start with, by role, from the pure `firstThing` in `lib/organizations/first-thing.ts`, shown by `FirstThingBlock`. Null means a quiet month or a search without a match, which keeps its own words. A new screen joins `FirstScreen`; never offer a button that the role, a pause or a missing pitch would refuse.
- Partner settings (MED-84): `/partner/settings` is a menu with a line for each setting, and each has its own address, `partnerSettingPath`: link to the exact one, never to the menu. `VENUE_SETTINGS` are the owner's and give staff a 404; `ACCOUNT_SETTINGS` are everyone's. `SettingsSections` has every section of a regular account's `/settings`; the workspace shows one at a time with `only`, so a new account setting goes there and in the menu.
- Booking history (MED-62): whatever a partner's team does to a booking by hand calls `recordBookingChange` in the same transaction. `was` holds only what the change replaced, and never anything about the guest, because erasing a contact doesn't touch it. Payments aren't repeated there: `listBookingHistory` adds them from `direct_payments`.
- Partner setup (MED-76): a new partner's owner is sent from `/partner` to `/partner/setup`, one question per screen, behind the `partner_onboarding` flag. The steps and which one is next are pure in `lib/organizations/setup-rules.ts`; `findSetup` reads whether a step is done from the partner's own data (a pitch, a place, a staff member or invite, an event), never from a stored tick, so work done in Settings counts. `organization_setups` keeps only what the data can't say: what the partner does, the steps skipped and when it was closed. A partner without a row that already has a pitch or an event is never sent there. The wizard has its own route group, `app/(setup)`, so its screens have no workspace menu. An address with a day, month or pitch never redirects. The pitches step saves a pitch's name, rate and hours in one transaction (`saveWholeSpace`), and `addSpaceLike` copies the rate and hours of another (MED-77); its form shares the fields in `setup-fields.tsx` with Settings. The place step is Settings' own `PlaceForm` with an action that also goes on (MED-78), and the team step runs Settings' invite actions from its own (MED-79). The last step books or adds through the workspace's own forms, whose saving is in `book-from-form.ts` and `add-from-form.ts`, and ends on the calendar with `?setup=done` (MED-80). What's still open is listed on the calendar (`setupList`, `loadSetupList`, MED-81), with the second sign-in step in it; while the flag is off, `AskSecondStep` asks for that alone. Staff have no wizard: accepting an invite opens `/partner/welcome`, whose tasks (`lib/organizations/staff-welcome.ts`) go through `may` (MED-82). A wizard action that saves through the workspace's functions calls `leaveIfSetupIsOff` first. In e2e, an owner without a pitch or event needs a closed `organization_setups` row, because the flag is global.
- Admin page (issue #80): `/admin` finds accounts and events. A ban is an `account_bans` row, saved while the person's sessions are deleted in the same transaction; it refuses their sign-in and hides the host's events via `hostBannedSql` in every public list, the map, the event page and `decideBooking`. Deleting an event is `cancelLockedEvent` (same as a host cancelling); deleting an account is the Settings path (`deleteAccountData`, which also deletes the `users` row). Admins can't act on themselves or other admins; deletions need the name typed. Every admin action (bans, deletions, group verification) writes `admin_actions` in the same transaction (`recordAdminAction`) and the owner gets a `notifyOwner` email; deleted accounts lose their name in the log. Viewing as someone (#80 part 2): our `view-as` plugin (`lib/auth/view-as-plugin.ts`) from a Server Action keeps the admin's session aside and starts one for the person that ends within an hour and is never renewed; `getSignedInSession().impersonatedBy` says it's happening; `ViewingAsBanner` shows it on every in-app screen; any action touching money or the account calls `blockedWhileViewingAs()` first (book, pay, cancel booking, payout account, password, delete account). e2e mints such a session with `signInAs({ impersonatedBy })`.
- Members-only events (`events.members_only`) are hidden from every public list and map and can only be booked by members of their group. Group changes lock the group row.

**Without internet (MED-91)**
- Check-in screens and tickets work offline; nothing else does. The live desk and `/offline` show the same `CheckInDesk`. With internet Meda decides on each ticket (`checkInGuest`); without, `decideAtDoor` (`lib/tickets/offline.ts`, pure) decides from the saved list, and the arrival waits on the device until `sendArrivals` gets it to `/api/check-in/<event>`.
- An arrival has an id made on the device, saved as `bookings.check_in_id`, so sending it again changes nothing. A live try that times out is kept under the same id. It carries how long ago it was (`agoMs`), never a time, because phones' clocks are wrong. `admitted` says the guest is already in: only then does a used, cancelled or foreign ticket become a `check_in_problems` row, which the check-in screen lists.
- That route stays compatible: a phone may send an arrival a week later, from an old build. It is a route because a server action's id changes with every build.
- `lib/tickets/door-store.ts` is the only code that touches what a device keeps (localStorage, keys `meda.v1.*`; change the version when a shape changes). Lists hold a hash of each ticket code (`ticketHash`), never the code. Lists and tickets go on signing out (`forgetSaved` on the form) and when another account saves something; unsent arrivals stay. Nothing is kept while an admin views Meda as someone.
- `public/service-worker.js` keeps one page, `/offline`, and the `/_next/static` files its HTML names. So that page must stay static and the same for everyone, and nothing it needs may come through `import()`. A new page that should open offline goes in the worker's `COVERED` list and in `OfflineScreen`. The worker runs only in production builds.

**Event cards and profiles (MED-38)**
- Grids of events use `EventCard`; the scrolling ones use `EventGrid`, which starts from the batch the page rendered and asks a route for more. A batch continues after an event (`EventCursor` in `lib/events/cursor.ts`), never from a page number, so nothing repeats or goes missing while events finish or appear. `/my-events` and the admin and partner lists still page.
- A clickable card is one link stretched over the card (`after:absolute after:inset-0` on the title's link); anything else pressable inside it is raised with `relative z-10`.
- `/people/<userId>` is a host's public profile, `/profile` the person's own page. A public profile exists only for someone who hosts a publicly listed event of their own (`publiclyHostedSql`); everyone else is a 404, and the host card links only when there is one (`hasPublicProfile`). It shows only what `publiclyListedSql` allows and never the email, bookings or groups. A partner's events count for the partner, never for its owner.

**Language (i18n)**
- The reader's locale is the `meda_locale` cookie (set by `setLocaleAction` from the header toggle or settings), else their browser's Accept-Language, else English (`lib/i18n`).
- Server components and actions call `await getLocale()` (`lib/i18n/server.ts`) and index the copy: `SETTINGS_COPY[locale].name`. Client components call `useLocale()`; the `(app)` layout's `LocaleFrame` provides it and sets `lang`. Rules in `lib/` that return messages take a `locale` argument (default English).
- Reading the cookie makes a screen render per request, so it must sit under `<Suspense>`; the `(app)` and `auth` layouts each wrap everything in one (fallbacks: the header's frame, the brand alone). Pages export `generateMetadata` (not a `metadata` constant) so titles translate.
- An Amharic version must have exactly the English keys: `Translation<T>` enforces it at compile time and `tests/repo.tests/translations.test.ts` checks every translated area (add new areas to its list). Amharic copy is a draft until a native speaker reviews it.
- Dates, prices and event types translate too: pass the locale to `formatEtb`/`formatShortDate`/… (`lib/format.ts`) and use `kindName`/`categoryName` (`lib/events/categories.ts`). Shared sync components (`EventSummary`, `Pager`) and small helpers take a `locale` prop instead of becoming async. Emails stay English for now.
- Tests render in English: `tests/support/vitest.setup.ts` mocks `getLocale`; set `vi.mocked(getLocale).mockResolvedValue("am")` or wrap a client component in `<LocaleProvider locale="am">` to test Amharic.

**Feature flags (MED-7 onward)**
- `lib/feature-flags/rules.ts` is the reviewed registry. Add a stable key and migration; all new flags start disabled. `registerFeatureFlags` inserts missing rows without overwriting operator choices.
- `featureEnabled` and `loadClientFlags` read committed database state without cross-request caching. Unknown/missing flags and storage errors fail closed; caught errors are reported. Never wrap them in `use cache`.
- `feature_flags` holds global boolean state plus monotonic versions; `feature_flag_changes` retains transactional history and anonymizes deleted actors in `deleteAccountData`.
- Open implementation PRs ready for review (never draft), stacked on their actual dependency branch. Use the exact Linear branch for each issue; include the parent PR and merge order in descriptions.

**Admin rights**
- `isAdmin` in `lib/admin/access.ts` reads `users.role` and `users.two_factor_enabled` on every decision, uncached: an admin without the second step (MED-44) has no admin rights, and `app/(app)/admin/layout.tsx` sends them to set it up. `isAdminAccount` is only for protecting an admin's account and showing the way there. Always await it. Admin account rows carry `isAdmin` for display; every mutation rechecks on the server.
- Only `npm run admin -- grant|remove <email>` changes the role (`lib/admin/grant.ts`), and only for a confirmed account. Never grant from a Server Action, on sign-in, at startup or in a deploy.
- Names and emails are only in `users`. A column that holds a person's id has a foreign key to it: `cascade` for what is only theirs, `set null` for records that outlive them (payments, payouts, reports). `events.organizer_id`, `groups.created_by` and the admin log have none on purpose: they keep the id of a deleted account, so look the host up in `users` before writing their id to a column with a foreign key (`notify` does).
- e2e global setup makes `E2E_ADMIN_ID` an admin with the second step on. A unit test's admin needs `twoFactorEnabled: true` too.

**Auth and routing**
- Return-after-sign-in (`lib/auth/return-path.ts`): only `safeReturnPath` values are trusted. The page stays in `?next=` and the auth forms send it (`ReturnPathField`); only a sent form writes the return cookie, which carries it across the emailed code. Never write it in the proxy: Next loads links ahead of time, and the proxy can't tell that from a visit.
- New signed-in paths go in `lib/routes.ts` and the proxy matcher; `tests/routes.tests/proxy.test.ts` checks they agree.

**Tests**
- Vendors (Chapa, email) are faked at their `lib/` wrapper; e2e runs with a fake Chapa and a fake mailbox. Read what the app emailed with `readEmail` (`tests/support/browser/fake-mailbox.ts`).
- e2e: rebuild (`npm run build`) before running specs; each test uses its own user ids; Leaflet maps need `expect(...).toPass()` because tiles and markers load late.
- Race fixes get a test that fails on the old code (PGlite interleaves `Promise.all` queries enough to show it).

**Messages and toasts** (issue #102)
- A short message about something the person just did (sign-in failed, wrong code, name taken, saved, booked, payment failed, link copied, message sent) is shown as a **toast** through the shared toaster (`components/ui/toaster.tsx`), never as a new inline paragraph or a one-off banner. Don't build a second toast.
- How: `LocaleFrame` mounts `<Toaster>` once per layout (`toastsAboveTabBar` lifts it over the partner phone tab bar). In a form, put `<ActionToast state={state} />` next to `useActionState`; it reads `{ error }` / `{ notice }` and `{ tone, message }`, and takes `read={(state) => ...}` for any other shape. For a message after a redirect, pass a `?param=` and render `<UrlToast kind text param />`, which shows it once and takes the param out of the address. Pick `kind` by outcome, never one kind for every notice: admin pages look it up in `lib/toasts/notice-kinds.ts` (a failure is `error`, nothing-to-do is `info`). For a message from client code (a copied link, a file the browser can't read), call `useToast()`.
- Stays inline, not a toast: an error about one field (next to that field, linked with `aria-describedby`; the action returns `{ error, field: "<input name>" }`, `toastFromState` skips it, and the form shows it with `fieldErrorOf` + `FieldError` / `fieldErrorProps` from `components/ui/field-error.tsx`), lasting page state (event full, pending payment, the notifications list), and anything the person must confirm (that's a dialog).
- Toasts are designed through the design-taste-frontend skill (§8) and match the app as it stands: existing `app/globals.css` tokens only (clay for errors, neutral for success/info), one soft shadow, no new colors or fonts. Honor reduced motion.
- Toast text comes from the copy dictionaries (English + Amharic, `lib/i18n`), never hard-coded. Errors use `role="alert"`, others `role="status"`; focus never moves to a toast and it can be closed by keyboard.
- Server actions keep returning `{ error }` / `{ notice }`; the client turns new state into a toast. A message that must survive a redirect goes in a URL param shown with `UrlToast` (admin `?notice=`, sign-in `?password=changed`).
- Tests: render inside the Toaster with `renderWithToaster` and assert with `findToast` / `queryToast` (`tests/support/test-toasts.tsx`). In e2e, use `toast(page, text)` / `latestToast(page)` from `tests/support/browser/toasts.ts`: each message is also in a hidden live region, so a plain `getByText` finds it twice.

**Pictures**
- Event and group galleries (issue #78): up to `GALLERY_MAX` pictures each, one cover (`gallery_pictures`, unique cover per owner). The browser resizes before upload; the server sniffs the real type (`lib/pictures/rules.ts`). Files go through `PictureStore` (`lib/pictures/store.ts`): an S3-compatible bucket (public-read, `PICTURE_*` env names, never the generic `AWS_*` ones) or, locally and in e2e, Postgres (`PICTURE_STORAGE=database`).
- Removing a picture, or deleting its event or group, leaves the row with no owner (`on delete set null`); `sweepOrphanPictures` deletes the file, then the row (hourly via `.github/workflows/sweep-pictures.yml`). Never cascade-delete these rows: the storage key would be lost.

**Home page graphics**
- React Bits components are vendored, not installed: copied from github.com/DavidHDev/react-bits into `components/react-bits/` with its licence (MIT + Commons Clause: fine inside Meda, never resell the components) and a header naming the commit. Pick ones with no extra dependencies, mark Meda's edits with "Meda change", load heavy ones (WebGL) with `next/dynamic` only when they near the screen, and honor reduced motion and data saver.

**Pull requests**
- Codex reviews every PR on GitHub. Verify each finding, fix the real ones with a test, reply on the thread with the commit, resolve it, then comment `@codex review` until it reports no findings and CI is green. Only then merge (squash).
- Stacked PRs: after the base squash-merges, `git rebase --onto origin/main <old-base-tip>` the next branch and force-push it.

## 18. Policy pages: keep them in step with the app

Meda's footer links, on every screen, to five public pages: **How Meda works** (`/how-meda-works`), **Terms** (`/terms`), **Privacy** (`/privacy`), **Security** (`/security`) and **Contact** (`/contact`). Their text is data in `lib/legal/` (one file per page; `documents.ts` lists them), rendered by `app/_components/legal-page.tsx`. People rely on them, so they must match what the app actually does.

**Update them in the same PR** whenever a change touches any of these:

- **Money**: prices, fees (`MEDA_FEE_PERCENT`), Chapa checkout, refunds and when they're owed, host payouts, holds, buyer guarantee.
- **Bookings and tickets**: hold length, spot limits, cancelling, check-in, QR codes.
- **Accounts**: sign-up, sign-in, passwords, what account deletion deletes, keeps or hands on (groups, hosted events, payments).
- **Data**: a new table or column about people, a new cookie, a new vendor that receives people's data (storage, email, maps, analytics), what others can see (hosts, group members, the public), how long anything is kept.
- **Admins and safety**: who counts as an admin, what they can do (ban, delete, impersonate, verify, refund), reports, red-flag review, new-host limits.
- **Groups and events**: who can create, edit, cancel, invite, verify; members-only rules; pictures.
- **Contact and security**: how to reach Meda (`MEDA_CONTACT_EMAIL`), security measures described on `/security`.

How:

- Edit the matching file in `lib/legal/` (usually `how-meda-works.ts`, plus `privacy.ts` or `terms.ts` when data or obligations change) and set `LEGAL_UPDATED` in `lib/legal/documents.ts` to the PR's date.
- Mark sections `status: "building"` while a feature is decided but not merged, and switch them to `"live"` in the PR that ships it. Put anything the owner hasn't decided (numbers, timings) in a `{ kind: "pending" }` block; never state an undecided value as final.
- Write plain English that states only what the code does; check each claim against the code. The pages are English only until a lawyer and a translator review them; their footer links and frame are translated in `lib/legal-copy.ts`.
- Say in the PR's Changes which policy pages changed, or "Policy pages: no change" when the PR touches the areas above but nothing they say.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

Feature guards (MED-10): `runWithFeature` checks at execution time before invoking the callback. Callers still authorize the user; an enabled flag never grants permission. Queued work rechecks at execution time. An operation that has already passed its guard may finish after a toggle commits.

Flag administration (MED-9): `changeFeatureFlag` derives identity from the authenticated session, refuses impersonation, locks the admin role row and flag row, rejects stale versions, and commits state plus audit atomically. No-op writes do not change version/history. Admin PATCH requires same-origin Origin; the console uses a Server Action with Next's CSRF protection. Client GET is authenticated and no-store, returning only safe booleans. Admin GET returns at most 30 recent audit records.

Frontend flags (MED-11): the app Suspense boundary loads initial client-safe values in `FeatureFlagsFrame`; the provider trusts them on first load and never refreshes on mount (updating a context while the page streams makes React re-render it and leaves duplicate content). `FeatureFlagsProvider` refreshes on navigation (path or query), focus, visibility and `meda:feature-flags-changed`. While a check is pending, a feature that was on is hidden but stays mounted (`Activity`), so forms keep what was typed; failed/unauthorized refreshes, confirmed-off flags and unknown keys remove gated UI and show the fallback. Request generations and abort cleanup prevent older responses from restoring stale enabled values. Backend authorization and guards remain authoritative.

Feature Flags console (MED-12): `/admin/feature-flags` lists persisted states and recent changes. Controls post versioned changes through a Server Action and keep confirmed state until the server revalidates. Conflicts reload current state, failed saves report errors without claiming success, and saved changes invalidate client providers. The admin-only navigation entry renders after authorization. Copy is English/Amharic in `lib/feature-flags-copy.ts`; admin status and flag history disclosures live in Privacy/Security.

Feature flag pilot (MED-13): `feature_flags_demo` gates an admin-console preview and `/api/feature-flags/preview`. The endpoint independently authenticates and checks the flag on every call. It is a read-only infrastructure demonstration, available to any authenticated caller while enabled, and never modifies money or product records. Chapa product rollout remains MED-16.

Chapa flag (MED-16): `chapa_payments` gates new paid holds, checkout (including the lower startCheckout entry point), paid-event selling checks, bank lookup and subaccount setup, plus their UI. Transactional callers pass their tx to `featureEnabled` to avoid opening another connection while a transaction waits. Free bookings, cancellations, ticket viewing, settlement callbacks/webhooks/return reconciliation and owed refunds continue independently; they resolve existing financial liabilities. Already-guarded in-flight operations may finish. Production migration defaults off; legacy tests opt into enabled Chapa fixtures explicitly, and e2e setup enables it for existing payment flows.

Flag guides and validation (MED-14, MED-15): `docs/feature-flags.md` has the developer guide (add, guard, test, retire), the operator guide, the rollout runbook and the validation matrix; keep them in step with the code. e2e specs that toggle a flag use `withFlagToItself`; `tests/browser.tests/payments-off.spec.ts` and `tests/browser.tests/public-side-off.spec.ts` switch flags other specs depend on, so they run in their own Playwright projects after all others.
