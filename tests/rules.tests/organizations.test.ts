import { describe, expect, it } from "vitest";
import { dealState, decideInvite, isCalendarDay, may, nextPaidUntil, normalizeEmail, type Access, type Permission } from "@/lib/organizations/rules";

describe("dealState", () => {
  it("covers the paid-until day itself, and is overdue the day after", () => {
    expect(dealState(null, "2026-12-22")).toBe("unpaid");
    expect(dealState("2026-12-22", "2026-12-22")).toBe("paid");
    expect(dealState("2026-12-21", "2026-12-22")).toBe("overdue");
  });
});

describe("nextPaidUntil", () => {
  it("counts a first payment from today and a late one from the day it was owed", () => {
    expect(nextPaidUntil(null, "month", "2026-12-22")).toBe("2027-01-22");
    expect(nextPaidUntil("2026-10-05", "month", "2026-12-22")).toBe("2026-11-05");
    expect(nextPaidUntil("2026-10-05", "year", "2026-12-22")).toBe("2027-10-05");
  });

  it("stops at the last day of a shorter month", () => {
    expect(nextPaidUntil("2027-01-31", "month", "2027-01-01")).toBe("2027-02-28");
    expect(nextPaidUntil("2028-02-29", "year", "2028-01-01")).toBe("2029-02-28");
  });

  it("refuses a day that doesn't exist", () => {
    expect(() => nextPaidUntil("2026-02-30", "month", "2026-12-22")).toThrow(RangeError);
  });
});

it("knows real days and normal emails", () => {
  expect(isCalendarDay("2028-02-29")).toBe(true);
  for (const day of ["2026-02-29", "2026-13-01", "22/12/2026", ""]) expect(isCalendarDay(day)).toBe(false);
  expect(normalizeEmail("  Owner@Pitch.ET ")).toBe("owner@pitch.et");
});

describe("decideInvite", () => {
  const invite = { email: "owner@pitch.et", createdAt: new Date("2026-12-20T00:00:00Z"), expiresAt: new Date("2027-01-03T00:00:00Z") };
  const user = { email: "Owner@pitch.et", emailVerified: true, createdAt: "2026-12-21T00:00:00Z" };
  const now = new Date("2026-12-22T00:00:00Z");

  it("is ready only for a confirmed account with that address, created after the invite", () => {
    expect(decideInvite({ invite, user, now })).toBe("ready");
    expect(decideInvite({ invite, user: null, now })).toBe("sign-up");
    expect(decideInvite({ invite, user: { ...user, email: "other@pitch.et" }, now })).toBe("wrong-email");
    expect(decideInvite({ invite, user: { ...user, emailVerified: false }, now })).toBe("unverified");
    expect(decideInvite({ invite, user: { ...user, emailVerified: undefined }, now })).toBe("unverified");
    expect(decideInvite({ invite, user: { ...user, createdAt: "2026-12-19T00:00:00Z" }, now })).toBe("existing-account");
  });

  it("expires at the moment it says", () => {
    expect(decideInvite({ invite, user, now: invite.expiresAt })).toBe("expired");
  });
});

describe("may", () => {
  const allowed = (access: Access) => PERMISSIONS.filter((permission) => may(access, permission));
  const PERMISSIONS: Permission[] = ["runEvents", "takeBookings", "recordMoney", "seeReports", "manageVenue"];

  it("gives each role its part of the work, and the totals to a manager only when the owner says so (MED-64)", () => {
    expect(allowed({ role: "owner", seesReports: false })).toEqual(PERMISSIONS);
    expect(allowed({ role: "manager", seesReports: false })).toEqual(["runEvents", "takeBookings", "recordMoney"]);
    expect(allowed({ role: "manager", seesReports: true })).toEqual(["runEvents", "takeBookings", "recordMoney", "seeReports"]);
    expect(allowed({ role: "receptionist", seesReports: false })).toEqual(["takeBookings"]);
    expect(allowed({ role: "accountant", seesReports: false })).toEqual(["recordMoney", "seeReports"]);
  });
});
