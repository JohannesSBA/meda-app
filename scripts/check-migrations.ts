/**
 * Fails when a migration that isn't on the base branch yet does more than add (AGENTS.md §16). Run it with
 * `npm run db:check-additive`, or `-- <branch>` to compare with a branch other than origin/main. Squawk
 * (.squawk.toml) reads the SQL; what it can't see is checked here.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export type Problem = { line: number; rule: string; message: string };

type Snapshot = { tables: Record<string, { checkConstraints?: Record<string, { value: string }> }> };

/** Squawk's rules against taking something away. A `squawk-ignore` comment can't switch these off. */
const ONLY_ADD = new Set([
  "adding-required-field",
  "ban-drop-column",
  "ban-drop-domain",
  "ban-drop-schema",
  "ban-drop-sequence",
  "ban-drop-table",
  "ban-drop-type",
  "ban-drop-view",
  "ban-set-schema",
  "ban-truncate-cascade",
  "changing-column-type",
  "renaming-column",
  "renaming-table",
]);

/** Squawk doesn't flag deleted rows, and doesn't read inside `DO` blocks and functions. */
const REMOVES = /\bdelete\s+from\b|\btruncate\b|\bdrop\s+(?:column|table|schema)\b|\brename\s+(?:column|to)\b/i;

/** Text that isn't run as SQL, or runs only as part of a block: block bodies, comments, quoted names and values. */
const NOT_CODE = /(\$\w*\$)[\s\S]*?\1|\/\*[\s\S]*?\*\/|--.*|"[^"]*"|'(?:[^']|'')*'/g;
const COMMENT = /\/\*[\s\S]*?\*\/|--.*/g;

const IGNORE = /^\s*--\s*squawk-ignore/;

/** The same text with everything but its line breaks blanked, so a position in the SQL still gives the line. */
const blank = (text: string) => text.replace(/[^\n]/g, " ");

/** The SQL that runs. A block's body keeps its quoted text, because `EXECUTE '…'` runs it. */
const codeOf = (sql: string) => sql.replace(NOT_CODE, (text, block?: string) => (block ? text.replace(COMMENT, blank) : blank(text)));

function runSquawk(sql: string): Problem[] {
  const run = spawnSync("node_modules/.bin/squawk", ["--reporter", "json", "--stdin-filepath", "migration.sql"], { input: sql, encoding: "utf8" });
  // 0 means nothing found and 1 means something was; anything else means Squawk itself didn't work.
  if (run.error) throw run.error;
  if (run.status !== 0 && run.status !== 1) throw new Error(`Squawk failed: ${run.stderr}`);
  const found = JSON.parse(run.stdout) as { line: number; rule_name: string; message: string }[];
  return found.map((one) => ({ line: one.line + 1, rule: one.rule_name, message: one.message }));
}

/** What is wrong with one migration, by line. */
export function problemsIn(sql: string): Problem[] {
  const lines = sql.split("\n");
  const problems = runSquawk(sql).filter((problem) => !ONLY_ADD.has(problem.rule));
  // Read again with the ignore comments made harmless, so they can't hide a rule in ONLY_ADD.
  problems.push(...runSquawk(sql.replaceAll("squawk-ignore", "squawk_ignore")).filter((problem) => ONLY_ADD.has(problem.rule)));

  const code = codeOf(sql);
  for (const match of code.matchAll(new RegExp(REMOVES, "gi"))) {
    const line = code.slice(0, match.index).split("\n").length;
    if (!problems.some((problem) => problem.line === line && ONLY_ADD.has(problem.rule))) {
      problems.push({ line, rule: "only-add", message: `"${match[0]}" takes something away` });
    }
  }

  lines.forEach((text, index) => {
    const reason = lines[index - 1] ?? "";
    if (IGNORE.test(text) && (!/^\s*--\s*\w/.test(reason) || IGNORE.test(reason))) {
      problems.push({ line: index + 1, rule: "ignore-needs-reason", message: "say why it is safe in a comment on the line above" });
    }
  });
  return problems.sort((a, b) => a.line - b.line);
}

/**
 * The values each list in a check allows, such as `"role" in ('owner', 'manager')`. A check can have several, also for
 * one column, so each is named after its column and its place among that column's lists.
 */
function allowedValues(check: string): Map<string, string[]> {
  const lists = new Map<string, string[]>();
  for (const [, column, list] of check.matchAll(/([\w".]+) in \(([^()]*)\)/gi)) {
    if (column.toLowerCase() === "not") continue;
    let place = 1;
    while (lists.has(`${column} ${place}`)) place += 1;
    lists.set(`${column} ${place}`, [...list.matchAll(/'((?:[^']|'')*)'/g)].map((match) => match[1]));
  }
  return lists;
}

/** Values the database accepts before and no longer after, as `check: value`. A list that is gone allows everything. */
export function removedValues(before: Snapshot, after: Snapshot): string[] {
  return Object.entries(before.tables).flatMap(([table, { checkConstraints = {} }]) =>
    Object.entries(checkConstraints).flatMap(([name, check]) => {
      const now = allowedValues(after.tables[table]?.checkConstraints?.[name]?.value ?? "");
      return [...allowedValues(check.value)].flatMap(([list, values]) => {
        const kept = now.get(list);
        return kept ? values.filter((value) => !kept.includes(value)).map((value) => `${name}: ${value}`) : [];
      });
    }),
  );
}

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** The schema after the last migration, from drizzle-kit's own files. */
function lastSnapshot(read: (path: string) => string): Snapshot {
  const { entries } = JSON.parse(read("drizzle/meta/_journal.json")) as { entries: { idx: number }[] };
  return JSON.parse(read(`drizzle/meta/${String(entries.at(-1)!.idx).padStart(4, "0")}_snapshot.json`)) as Snapshot;
}

function main(base: string): void {
  const start = git("merge-base", base, "HEAD").trim();
  const changed = git("diff", "--name-only", "--diff-filter=d", start, "--", "drizzle/*.sql");
  const untracked = git("ls-files", "--others", "--exclude-standard", "--", "drizzle/*.sql");
  const files = `${changed}${untracked}`.split("\n").filter((file) => file && existsSync(file));

  const found = files.flatMap((file) => problemsIn(readFileSync(file, "utf8")).map((one) => `${file}:${one.line} ${one.rule}: ${one.message}`));
  const values = removedValues(
    lastSnapshot((path) => git("show", `${start}:${path}`)),
    lastSnapshot((path) => readFileSync(path, "utf8")),
  );
  found.push(...values.map((value) => `lib/db/schema.ts allowed value removed from ${value}`));

  if (found.length > 0) {
    console.error(found.join("\n"));
    console.error('\nMigrations only add. Mark what is no longer used as obsolete instead: docs/releasing.md, "Migrations only add".');
    process.exitCode = 1;
    return;
  }
  console.info(files.length > 0 ? `Only adds: ${files.join(", ")}` : `No new migrations since ${base}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv[2] ?? "origin/main");
