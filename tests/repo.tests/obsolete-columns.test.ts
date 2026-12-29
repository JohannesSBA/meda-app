// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** Account deletion still clears obsolete columns and tables, which can hold personal data. */
const MAY_NAME_THEM = new Set(["lib/db/schema.ts", "lib/account/queries.ts"]);

/** Such as `events.obsoleteKind`. The `obsolete` prefix already stops code that uses the old key from compiling. */
it("uses no obsolete column or table (MED-92)", () => {
  const files = globSync(["{app,components,lib,scripts}/**/*.{ts,tsx,mjs}", "*.ts"]).map((file) => file.replaceAll("\\", "/"));
  expect(files.length).toBeGreaterThan(300);
  const using = files.filter((file) => !MAY_NAME_THEM.has(file) && /\bobsolete[A-Z]/.test(readFileSync(file, "utf8")));
  expect(using).toEqual([]);
});
