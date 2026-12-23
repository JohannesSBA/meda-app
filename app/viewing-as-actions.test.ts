// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Actions an admin may run while viewing Meda as someone, and why each is safe. */
const ALLOWED: Record<string, string> = {
  setLocaleAction: "only sets a cookie in the admin's own browser",
  signOutAction: "ends the admin's view, not the person's sessions",
  stopViewingAsAction: "is how viewing ends",
};

/** Screens nobody reaches with a viewed session: signing in, and the admin pages, which refuse anyone but an admin. */
const OUT_OF_REACH = ["app/auth/", "app/(app)/admin/"];

/** Each exported action with its own source, so one guarded action can't cover for the next. */
function actionsIn(file: string): { name: string; source: string }[] {
  const source = readFileSync(file, "utf8");
  if (!/^"use server";/m.test(source)) return [];
  const starts = [...source.matchAll(/^export (?:const|async function) (\w+)/gm)];
  return starts.map((match, index) => ({ name: match[1], source: source.slice(match.index, starts[index + 1]?.index) }));
}

describe("actions while an admin views Meda as someone (MED-50)", () => {
  const files = globSync(["app/**/*.ts", "lib/**/*.ts"]).filter((file) => !file.endsWith(".test.ts"));
  const actions = files.filter((file) => !OUT_OF_REACH.some((folder) => file.startsWith(folder))).flatMap(actionsIn);

  it("finds the actions", () => {
    expect(actions.map(({ name }) => name)).toEqual(expect.arrayContaining(["checkInAction", "updateNameAction", "bookSpotsAction", "setLocaleAction"]));
  });

  it("are all refused, except the few listed above", () => {
    const open = actions.filter(({ source }) => !source.includes("blockedWhileViewingAs()")).map(({ name }) => name);
    expect(open.filter((name) => !(name in ALLOWED))).toEqual([]);
  });
});
