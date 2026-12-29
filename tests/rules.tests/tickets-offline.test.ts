// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decideAtDoor, isStillNeeded, withArrivals, type DoorGuest, type UnsentArrival } from "@/lib/tickets/offline";

const HOUR = 60 * 60 * 1000;
const code = (hex: string, signature = "A") => `T1.${hex.repeat(32)}.${signature.repeat(22)}`;
const id = (hex: string) => [8, 4, 4, 4, 12].map((length) => hex.repeat(length)).join("-");
const abebe: DoorGuest = { bookingId: id("a"), name: "Abebe", spots: 2, hash: "hash-a", checkedInAt: null };
const tirunesh: DoorGuest = { bookingId: id("b"), name: "Tirunesh", spots: 1, hash: "hash-b", checkedInAt: "2026-12-19T12:00:00.000Z" };
const guests = [abebe, tirunesh];
const lateArrival: UnsentArrival = { id: "1", eventId: "e", at: Date.parse("2026-12-19T12:30:00Z"), endsAt: 0, ticket: { code: code("c") } };

describe("deciding at the door without internet", () => {
  it("lets a listed guest in, by ticket or by name", () => {
    expect(decideAtDoor({ code: code("a"), hash: "hash-a" }, { guests, letIn: [] })).toEqual({ kind: "in", guest: abebe });
    expect(decideAtDoor({ bookingId: abebe.bookingId }, { guests, letIn: [] })).toEqual({ kind: "in", guest: abebe });
  });

  it("says when they already came", () => {
    expect(decideAtDoor({ code: code("b"), hash: "hash-b" }, { guests, letIn: [] })).toEqual({ kind: "already", name: "Tirunesh", at: tirunesh.checkedInAt });
  });

  it("isn't sure about a ticket that isn't on the list, until staff let it in once", () => {
    const late = { code: ` ${code("c")} `, hash: "hash-c" };
    expect(decideAtDoor(late, { guests, letIn: [] })).toEqual({ kind: "unsure" });
    expect(decideAtDoor(late, { guests, letIn: [lateArrival] })).toEqual({ kind: "already", name: null, at: "2026-12-19T12:30:00.000Z" });
  });

  it("refuses what isn't a ticket, and a listed booking with a made-up signature", () => {
    expect(decideAtDoor({ code: "https://example.com", hash: "x" }, { guests, letIn: [] })).toEqual({ kind: "bad" });
    expect(decideAtDoor({ code: code("a", "Z"), hash: "x" }, { guests, letIn: [] })).toEqual({ kind: "bad" });
  });

  it("marks arrivals on the list and keeps a time already there", () => {
    const at = "2026-12-19T13:00:00.000Z";
    expect(withArrivals(guests, new Map([[abebe.bookingId, at], [tirunesh.bookingId, at]])).map(({ checkedInAt }) => checkedInAt)).toEqual([at, tirunesh.checkedInAt]);
  });

  it("keeps a list six hours past the event, or up to a week while arrivals are unsent", () => {
    const saved = { endsAt: 1_000 * HOUR };
    expect(isStillNeeded(saved, false, 1_005 * HOUR)).toBe(true);
    expect(isStillNeeded(saved, false, 1_007 * HOUR)).toBe(false);
    expect(isStillNeeded(saved, true, 1_007 * HOUR)).toBe(true);
    expect(isStillNeeded(saved, true, (1_001 + 7 * 24) * HOUR)).toBe(false);
  });
});
