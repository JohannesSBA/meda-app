# Releasing

`main` is where work is merged. `release` is what users see: AletCloud builds and runs that branch and no other.
Merging into `main` changes nothing for users until the next release.

Nobody pushes to `release`. It changes only through pull requests with green CI, and the owner decides when each one is merged.

## Cut a release

1. Check that CI on `main` is green.
2. Open a pull request from `main` into `release`, titled `Release v0.03`: the number after the last one on GitHub's Releases page.
   In the description, list:
   - the Linear issues it brings;
   - new or changed settings: compare `.env.example` with `git diff origin/release origin/main -- .env.example`;
   - migrations: `git diff --stat origin/release origin/main -- drizzle`.
3. Add new settings on AletCloud **before** merging. The app reads them when it starts.
4. When CI is green and the owner says yes, merge with **Create a merge commit**. Never squash or rebase into `release`:
   Git would lose track of what is already there, and the next release would conflict with this one.
5. Wait for the "App started" email and check that the commit it names is the newest one on `release`.
   If it doesn't come, the new version didn't start, and the reason is in AletCloud's log.
6. Publish it on GitHub under Releases, with the tag `v0.03` on `release` and notes in plain words:
   what people see on the live site now, what is behind a switch and whether that switch is on, known limits, and pictures of the live site.

## Urgent fix

Fix it on `main` first, with a test, as always. Then bring only that fix to `release`:

```bash
git fetch origin
git switch -c fix-on-release origin/release
git cherry-pick -x -m 1 <merge commit of the fix on main>   # without "-m 1" if it was squashed into one commit
git push -u origin fix-on-release
```

Open a pull request from that branch into `release`, titled `Release v0.03.1: <what it fixes>`, then continue from step 3 above.
Git now counts the fix as two different changes, so the next release can conflict with it. If it does, open that release from a branch instead of `main`:
check that `release` holds nothing `main` lacks, then `git switch -c next-release origin/main && git merge -s ours origin/release`.

A fix that needs a migration can't be picked alone when `main` holds older migrations that aren't released: cut a full release instead.

## Undo a release

Revert it on `release`, through a pull request too:

```bash
git fetch origin
git switch -c undo-release origin/release
git revert -m 1 <merge commit of the bad release>
git push -u origin undo-release
```

- The database isn't undone. The previous version runs on the new tables, which is why migrations follow the rule below.
- **Before the next release, revert the revert.** Git counts the undone work as already released, so the next pull request from `main`
  would leave it out without a word. Start a branch from `origin/release`, run `git revert <the undo commit>`, merge `origin/main` into
  that branch, and open the release pull request from it.

## Migrations only add

The app applies its migrations before it starts, while the version before it is still serving people, and an undo puts that version back on the new tables. So a migration may add tables, columns, indexes and allowed values, and never takes anything away. A new column is optional or has a default.

CI checks this on every pull request (`npm run db:check-additive`). It refuses dropped, renamed or retyped columns and tables, deleted rows, and values taken out of a check.

To stop using a column or a table, mark it obsolete:

1. In `lib/db/schema.ts`, put `obsolete` in front of its key and keep its name in the database: `kind: text("kind")` becomes `obsoleteKind: text("kind")`. Say in its comment since when, and what replaced it.
2. Remove everything that no longer compiles, and its test data. Then search for the old key and the database name: the compiler misses SQL written as text, and rows built in a helper before they are saved.
3. If the column is required and has no default, new rows need one: add `.default(…)`, or drop `.notNull()`.
4. Run `npm run db:generate`. It finds nothing to change unless step 3 did.

Account deletion (`lib/account/queries.ts`) is the one place that still uses obsolete columns and tables, because they can hold personal data.

An allowed value works the same way: the code stops writing it, and the database keeps accepting it.

Squawk also warns about changes that are risky without taking anything away, such as making a column optional. If one is right, say why in a comment, with the ignore on the next line:

```sql
-- Guests without an account have no user id (MED-34).
-- squawk-ignore ban-drop-not-null
ALTER TABLE "bookings" ALTER COLUMN "user_id" DROP NOT NULL;
```

## Scheduled jobs follow `main`

GitHub runs scheduled workflows (`.github/workflows/`) from `main`, but they call the live site, which runs `release`.
Merge a new job's workflow only after its endpoint is released, or it fails on every run until then.
