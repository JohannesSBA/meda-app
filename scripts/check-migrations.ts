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

const IGNORE = /^\s*--\s*squawk-ignore/;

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

  // Comments go, but the length of the text stays, so a position in it still gives the line.
  const code = sql.replace(/--.*$/gm, (comment) => " ".repeat(comment.length));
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

/** The values a check such as `"role" in ('owner', 'manager')` allows, or null for any other check. */
function allowedValues(check: string | undefined): string[] | null {
  const list = check?.match(/^\S+ in \(([^()]*)\)$/i)?.[1];
  return list === undefined ? null : [...list.matchAll(/'([^']*)'/g)].map((match) => match[1]);
}

/** Values the database accepts before and no longer after, as `check: value`. */
export function removedValues(before: Snapshot, after: Snapshot): string[] {
  return Object.entries(before.tables).flatMap(([table, { checkConstraints = {} }]) =>
    Object.entries(checkConstraints).flatMap(([name, check]) => {
      const kept = allowedValues(after.tables[table]?.checkConstraints?.[name]?.value);
      return kept ? (allowedValues(check.value) ?? []).filter((value) => !kept.includes(value)).map((value) => `${name}: ${value}`) : [];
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
