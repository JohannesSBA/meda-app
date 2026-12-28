// @vitest-environment node
import { describe, expect, it } from "vitest";
import { problemsIn, removedValues } from "@/scripts/check-migrations";

const rules = (sql: string) => problemsIn(sql).map((problem) => problem.rule);

describe("problemsIn", () => {
  it.each([
    ["a new table with an index", `CREATE TABLE "t" ("id" uuid PRIMARY KEY NOT NULL, "a" text NOT NULL);--> statement-breakpoint\nCREATE INDEX "t_a_idx" ON "t" USING btree ("a");`],
    ["an optional column", `ALTER TABLE "events" ADD COLUMN "note" text;`],
    ["a required column with a default", `ALTER TABLE "events" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;`],
    ["a link to another table", `ALTER TABLE "events" ADD CONSTRAINT "fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE cascade ON UPDATE no action;`],
    ["a check written again with one more value", `ALTER TABLE "t" DROP CONSTRAINT "k";--> statement-breakpoint\nALTER TABLE "t" ADD CONSTRAINT "k" CHECK ("t"."a" in ('x', 'y'));`],
    ["filling in a new column", `UPDATE "events" SET "note" = '' WHERE "note" IS NULL;`],
    ["a feature flag", `INSERT INTO feature_flags (key) VALUES ('x') ON CONFLICT (key) DO NOTHING;`],
    ["a comment about dropping", `-- We never drop column "kind" or delete from "events".\nALTER TABLE "events" ADD COLUMN "note" text;`],
    ["a value that reads like SQL", `ALTER TABLE "events" ADD COLUMN "note" text DEFAULT 'it''s truncate';`],
    ["a column named like SQL", `ALTER TABLE "events" ADD COLUMN "truncate" text;`],
    ["a block comment about dropping", `/* Never drop column kind,\n or delete from events. */\nALTER TABLE "events" ADD COLUMN "note" text;`],
  ])("allows %s", (_, sql) => {
    expect(problemsIn(sql)).toEqual([]);
  });

  it.each([
    ["dropping a column", `ALTER TABLE "events" DROP COLUMN "kind";`, "ban-drop-column"],
    ["dropping a table", `DROP TABLE "events";`, "ban-drop-table"],
    ["renaming a column", `ALTER TABLE "events" RENAME COLUMN "kind" TO "type";`, "renaming-column"],
    ["renaming a table", `ALTER TABLE "events" RENAME TO "happenings";`, "renaming-table"],
    ["changing a type", `ALTER TABLE "events" ALTER COLUMN "kind" SET DATA TYPE varchar;`, "changing-column-type"],
    ["a required column without a default", `ALTER TABLE "events" ADD COLUMN "note" text NOT NULL;`, "adding-required-field"],
    ["deleting rows", `DELETE FROM "events" WHERE "kind" = 'x';`, "only-add"],
    ["emptying a table", `TRUNCATE "events";`, "only-add"],
    ["dropping a column inside a block", `DO $$ BEGIN ALTER TABLE events DROP COLUMN kind; END $$;`, "only-add"],
    ["running text that drops a column", `DO $body$ BEGIN EXECUTE 'ALTER TABLE events DROP COLUMN kind'; END $body$;`, "only-add"],
  ])("refuses %s, also with an ignore comment", (_, sql, rule) => {
    expect(rules(sql)).toEqual([rule]);
    expect(rules(`-- Nobody uses it.\n-- squawk-ignore ${rule}\n${sql}`)).toContain(rule);
    expect(rules(`-- Nobody uses it.\n-- squawk-ignore-file\n${sql}`)).toContain(rule);
  });

  it("names the line", () => {
    expect(problemsIn(`ALTER TABLE "events" ADD COLUMN "note" text;--> statement-breakpoint\nALTER TABLE "events" DROP COLUMN "kind";`)).toMatchObject([{ line: 2, rule: "ban-drop-column" }]);
  });

  it("allows a risky change only with a reason", () => {
    const optional = `ALTER TABLE "bookings" ALTER COLUMN "user_id" DROP NOT NULL;`;
    expect(rules(optional)).toEqual(["ban-drop-not-null"]);
    expect(rules(`-- squawk-ignore ban-drop-not-null\n${optional}`)).toEqual(["ignore-needs-reason"]);
    expect(rules(`-- Guests without an account have no user id.\n-- squawk-ignore ban-drop-not-null\n${optional}`)).toEqual([]);
  });
});

describe("removedValues", () => {
  const roles = (value: string) => ({ tables: { "public.members": { checkConstraints: { role_known: { value } } } } });
  const before = roles(`"members"."role" in ('owner', 'manager', 'staff')`);

  it("names a value the database would stop accepting", () => {
    expect(removedValues(before, roles(`"members"."role" in ('owner', 'manager')`))).toEqual(["role_known: staff"]);
  });

  it("reads every list in a check with several", () => {
    const check = (first: string, second: string) => roles(`(kind = 'expense' and category in (${first})) or (kind = 'income' and category in (${second}))`);
    expect(removedValues(check("'water', 'other'", "'rental', 'other'"), check("'water', 'other'", "'rental'"))).toEqual(["role_known: other"]);
    expect(removedValues(check("'water'", "'rental'"), check("'water', 'other'", "'rental', 'other'"))).toEqual([]);
  });

  it("allows more values, and checks that aren't lists", () => {
    expect(removedValues(before, roles(`"members"."role" in ('owner', 'manager', 'staff', 'guard')`))).toEqual([]);
    expect(removedValues(roles(`"members"."role" <> 'guest'`), roles(`"members"."role" <> ''`))).toEqual([]);
  });
});
