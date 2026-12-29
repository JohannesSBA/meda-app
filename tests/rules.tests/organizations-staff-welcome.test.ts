import { describe, expect, it } from "vitest";
import { may, STAFF_ROLES } from "@/lib/organizations/rules";
import { firstScreen, STAFF_TASK_LINKS, staffWelcome } from "@/lib/organizations/staff-welcome";

const READY = { offers: "both", done: ["pitches", "place"] } as const;
const as = (role: (typeof STAFF_ROLES)[number], seesReports = false) => ({ role, seesReports });

describe("staffWelcome (MED-82)", () => {
  it("names the things each role does most", () => {
    expect(staffWelcome(as("manager"), READY, false).tasks).toEqual(["book-pitch", "add-event", "write-expense"]);
    expect(staffWelcome(as("receptionist"), READY, false).tasks).toEqual(["book-pitch", "find-guest", "check-in"]);
    expect(staffWelcome(as("accountant"), READY, false).tasks).toEqual(["see-reports", "write-expense", "download-numbers"]);
  });

  it.each(STAFF_ROLES)("never offers a %s a screen the role can't open", (role) => {
    const { tasks } = staffWelcome(as(role), READY, false);
    expect(tasks.length).toBeGreaterThan(1);
    for (const task of tasks) expect(may(as(role), STAFF_TASK_LINKS[task].needs), task).toBe(true);
  });

  it("says what only the owner can add before a pitch can be booked", () => {
    expect(staffWelcome(as("receptionist"), { offers: "pitches", done: [] }, false)).toEqual({ tasks: ["find-guest", "check-in"], missing: ["pitches", "place"] });
    expect(staffWelcome(as("manager"), { offers: null, done: ["pitches"] }, false).missing).toEqual(["place"]);
    expect(staffWelcome(as("accountant"), { offers: "pitches", done: [] }, false).missing).toEqual([]);
  });

  it("lets a pitch be booked where the latest event was, while no place is saved", () => {
    expect(staffWelcome(as("receptionist"), { offers: null, done: ["pitches", "first"] }, false)).toEqual({ tasks: ["book-pitch", "find-guest", "check-in"], missing: [] });
  });

  it("leaves pitches out for a partner that only runs events", () => {
    expect(staffWelcome(as("manager"), { offers: "events", done: [] }, false)).toEqual({ tasks: ["add-event", "write-expense"], missing: [] });
    expect(staffWelcome(as("receptionist"), { offers: null, done: ["first"] }, false).missing).toEqual([]);
  });

  it("offers no bookings or events while the partner is paused", () => {
    expect(staffWelcome(as("manager"), READY, true).tasks).toEqual(["write-expense"]);
    expect(staffWelcome(as("accountant"), READY, true).tasks).toHaveLength(3);
  });

  it("starts the accountant on the reports and everyone else on the calendar", () => {
    expect(STAFF_ROLES.map((role) => firstScreen(as(role)))).toEqual(["calendar", "calendar", "reports"]);
  });
});
