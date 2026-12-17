// @vitest-environment node
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterAll, expect, it } from "vitest";

// Guards against changing lib/db/schema.ts without running `npm run db:generate`:
// generating again from a copy of drizzle/ must find nothing new to write.
const scratch = mkdtempSync(join(tmpdir(), "meda-drizzle-"));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

it("has a migration for every schema change", () => {
  cpSync("drizzle", scratch, { recursive: true });
  const before = readdirSync(scratch).sort();

  // drizzle-kit prefixes --out with "./", so it needs a path relative to the repo root.
  const output = execFileSync(
    "npx",
    [
      "drizzle-kit",
      "generate",
      "--dialect",
      "postgresql",
      "--schema",
      "./lib/db/schema.ts",
      "--out",
      relative(process.cwd(), scratch),
    ],
    { encoding: "utf8", stdio: "pipe" },
  );

  expect(output).toContain("No schema changes");
  expect(readdirSync(scratch).sort()).toEqual(before);
}, 60_000);
