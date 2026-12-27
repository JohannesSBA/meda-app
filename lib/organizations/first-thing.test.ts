import { describe, expect, it } from "vitest";
import { firstThing, type FirstScreen, type StartedFacts } from "@/lib/organizations/first-thing";
import { ORGANIZATION_ROLES, type OrganizationRole } from "@/lib/organizations/rules";

const NEW: StartedFacts = { offers: "both", done: ["pitches", "place"], hasOwnEvent: false, hasBooking: false, hasMoney: false };
const SCREENS: readonly FirstScreen[] = ["calendar", "events", "bookings", "guests", "money", "reports"];
const as = (role: OrganizationRole) => ({ role, seesReports: false });
const start = (screen: FirstScreen, role: OrganizationRole = "owner", facts: Partial<StartedFacts> = {}) => firstThing(screen, { ...NEW, ...facts }, as(role), false)?.start;

describe("firstThing (MED-83)", () => {
  it("starts each of the owner's screens with the right form", () => {
    expect(SCREENS.map((screen) => start(screen))).toEqual(["book-pitch", "add-event", "book-pitch", "book-pitch", "write-expense", "book-pitch"]);
  });

  it("leads the owner to what is missing before a pitch can be booked", () => {
    expect(start("bookings", "owner", { done: [] })).toBe("add-pitch");
    expect(start("calendar", "owner", { done: ["pitches"] })).toBe("set-place");
  });

  it("tells staff that the owner has to add it, and offers only what their role does", () => {
    expect(firstThing("bookings", { ...NEW, done: [] }, as("receptionist"), false)).toEqual({ screen: "bookings", start: null, waitsFor: "pitches" });
    expect(firstThing("calendar", { ...NEW, done: ["pitches"] }, as("manager"), false)).toEqual({ screen: "calendar", start: "add-event", waitsFor: "place" });
    expect(start("events", "receptionist")).toBeNull();
    expect(start("reports", "accountant")).toBe("write-expense");
  });

  it("starts a partner that runs events with one, and then with sharing it", () => {
    const facts = { offers: "events", done: [] } as const;
    expect(["calendar", "bookings", "guests"].map((screen) => start(screen as FirstScreen, "manager", facts))).toEqual(["add-event", "add-event", "add-event"]);
    expect(start("bookings", "receptionist", { offers: "events", done: ["first"], hasOwnEvent: true })).toBe("open-events");
  });

  it("keeps the report once an event fills a pitch, also when nobody booked it", () => {
    expect(firstThing("reports", { ...NEW, done: ["pitches", "place", "first"], hasOwnEvent: true }, as("owner"), false)).toBeNull();
    expect(firstThing("reports", { ...NEW, hasMoney: true }, as("owner"), false)).toBeNull();
  });

  it("goes once there was something, and offers only what a paused partner still can", () => {
    const facts: StartedFacts = { offers: "both", done: ["pitches", "place", "first"], hasOwnEvent: true, hasBooking: true, hasMoney: true };
    for (const screen of SCREENS) {
      expect(firstThing(screen, facts, as("owner"), false), screen).toBeNull();
      for (const role of ORGANIZATION_ROLES) expect([null, "write-expense"], screen).toContain(firstThing(screen, NEW, as(role), true)?.start);
    }
    expect(firstThing("money", NEW, as("owner"), true)?.start).toBe("write-expense");
    expect(firstThing("bookings", NEW, as("owner"), true)?.start).toBeNull();
  });
});
