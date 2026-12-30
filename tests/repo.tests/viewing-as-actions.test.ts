// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readActions } from "@/tests/support/test-actions";

/** Actions an admin may run while viewing Meda as someone, and why each is safe. */
const ALLOWED: Record<string, string> = {
  setLocaleAction: "only sets a cookie in the admin's own browser",
  setCityAction: "only sets a cookie in the admin's own browser",
  askSecondStepLaterAction: "only sets a cookie in the admin's own browser",
  signOutAction: "ends the admin's view, not the person's sessions",
  stopViewingAsAction: "is how viewing ends",
};

/** Screens nobody reaches with a viewed session: signing in, and the admin pages, which refuse anyone but an admin. */
const OUT_OF_REACH = ["app/auth/", "app/(app)/admin/"];

describe("actions while an admin views Meda as someone (MED-50)", () => {
  const actions = readActions("actions").filter(({ file }) => !OUT_OF_REACH.some((folder) => file.startsWith(folder)));

  it("finds the actions", () => {
    expect(actions.map(({ name }) => name)).toEqual(expect.arrayContaining(["updateNameAction", "bookSpotsAction", "setLocaleAction"]));
  });

  it("are all refused, except the few listed above", () => {
    const open = actions.filter(({ source }) => !source.includes("blockedWhileViewingAs()")).map(({ name }) => name);
    expect(open.filter((name) => !(name in ALLOWED))).toEqual([]);
  });
});
