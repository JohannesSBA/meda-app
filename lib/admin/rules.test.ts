import { describe, expect, it } from "vitest";
import { ADMIN_REASON_MAX, confirmsName, decideAccountAction, parseAdminReason, readAdminIds } from "@/lib/admin/rules";

describe("admins", () => {
  it("reads ADMIN_USER_IDS split by commas or spaces", () => {
    expect([...readAdminIds({ ADMIN_USER_IDS: " a, b  c,," })]).toEqual(["a", "b", "c"]);
    expect(readAdminIds({}).size).toBe(0);
  });


});

describe("admin action rules (issue #80)", () => {
  it("takes a trimmed reason of 1 to ADMIN_REASON_MAX characters", () => {
    expect(parseAdminReason("  Fake event  ")).toBe("Fake event");
    expect(parseAdminReason("   ")).toBeNull();
    expect(parseAdminReason(null)).toBeNull();
    expect(parseAdminReason("x".repeat(ADMIN_REASON_MAX))).toHaveLength(ADMIN_REASON_MAX);
    expect(parseAdminReason("x".repeat(ADMIN_REASON_MAX + 1))).toBeNull();
  });

  it("confirms a deletion only when the name typed matches, ignoring case and outer spaces", () => {
    expect(confirmsName("  bole MORNING run ", "Bole morning run")).toBe(true);
    expect(confirmsName("Bole morning", "Bole morning run")).toBe(false);
    expect(confirmsName("", "  ")).toBe(false);
    expect(confirmsName(null, "Bole")).toBe(false);
  });

  it("refuses banning or deleting yourself or another admin", () => {
    expect(decideAccountAction({ adminId: "admin-1", targetId: "admin-1", targetIsAdmin: true })).toEqual({ ok: false, reason: "self" });
    expect(decideAccountAction({ adminId: "admin-1", targetId: "admin-2", targetIsAdmin: true })).toEqual({ ok: false, reason: "admin" });
    expect(decideAccountAction({ adminId: "admin-1", targetId: "person", targetIsAdmin: false })).toEqual({ ok: true });
  });
});
