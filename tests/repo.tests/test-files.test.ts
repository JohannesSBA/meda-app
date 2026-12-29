// @vitest-environment node
import { globSync } from "node:fs";
import { sep } from "node:path";
import { expect, it } from "vitest";

const LAYERS = ["actions", "lib", "queries", "repo", "routes", "rules", "screens", "services"];
const NOT_OURS = new Set(["node_modules", ".next", ".git", ".agents", ".taste-skill"]);

/** Vitest and Playwright only look in these folders, so a test anywhere else would never run. */
it("keeps every test in the folder of its layer (MED-75)", () => {
  const files = globSync("**/*.{test,spec}.{ts,tsx,mts}", { exclude: (path) => NOT_OURS.has(path.split(sep)[0]) }).map((file) => file.split(sep).join("/"));
  const inItsLayer = new RegExp(`^tests/(?:(?:${LAYERS.join("|")})\\.tests/[^/]+\\.test\\.tsx?|browser\\.tests/[^/]+\\.spec\\.ts)$`);
  expect(files.length).toBeGreaterThan(300);
  expect(files.filter((file) => !inItsLayer.test(file))).toEqual([]);
});
