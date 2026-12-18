import { describe, expect, it } from "vitest";
import { isAdmin, readAdminIds } from "@/lib/admin/rules";

describe("admins", () => {
  it("reads ADMIN_USER_IDS split by commas or spaces", () => {
    expect([...readAdminIds({ ADMIN_USER_IDS: " a, b  c,," })]).toEqual(["a", "b", "c"]);
    expect(readAdminIds({}).size).toBe(0);
  });

  it("counts only listed people, and nobody without an id", () => {
    const env = { ADMIN_USER_IDS: "owner-1" };
    expect(isAdmin("owner-1", env)).toBe(true);
    expect(isAdmin("someone", env)).toBe(false);
    expect(isAdmin(null, env)).toBe(false);
    expect(isAdmin("", { ADMIN_USER_IDS: "" })).toBe(false);
  });
});
