// @vitest-environment node
import { describe, expect, it } from "vitest";
import { arrivedAt, MAX_ARRIVALS, parseArrivals } from "@/lib/tickets/arrivals";
import { guestAtDoor } from "@/tests/support/test-arrival";

const bookingId = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";
const now = new Date("2026-12-19T12:50:00Z");

describe("arrivals", () => {
  it("counts the time back from now, so a phone's wrong clock doesn't matter", () => {
    expect(arrivedAt({ agoMs: 60_000 }, now)).toEqual(new Date("2026-12-19T12:49:00Z"));
  });

  it("never puts one in the future, or longer ago than a phone keeps them", () => {
    expect(arrivedAt({ agoMs: -5_000 }, now)).toEqual(now);
    expect(arrivedAt({ agoMs: 1e15 }, now)).toEqual(new Date("2026-12-11T12:50:00Z"));
  });

  it("reads what a phone sends, also an empty list", () => {
    const arrivals = [guestAtDoor({ bookingId }), guestAtDoor({ code: "T1.x" }, { agoMs: 9, admitted: true })];
    expect(parseArrivals({ arrivals })).toEqual(arrivals);
    expect(parseArrivals({ arrivals: [] })).toEqual([]);
  });

  it.each([
    ["nothing", null],
    ["no list", { arrivals: "x" }],
    ["too many", { arrivals: Array.from({ length: MAX_ARRIVALS + 1 }, () => guestAtDoor({ bookingId })) }],
    ["a malformed arrival id", { arrivals: [guestAtDoor({ bookingId }, { id: "1" })] }],
    ["a malformed booking", { arrivals: [guestAtDoor({ bookingId: "1" })] }],
    ["an empty code", { arrivals: [guestAtDoor({ code: " " })] }],
    ["an endless code", { arrivals: [guestAtDoor({ code: "x".repeat(201) })] }],
    ["no time", { arrivals: [{ ...guestAtDoor({ bookingId }), agoMs: null }] }],
    ["no word on whether they were let in", { arrivals: [{ ...guestAtDoor({ bookingId }), admitted: undefined }] }],
  ])("refuses %s", (_what, body) => {
    expect(parseArrivals(body)).toBeNull();
  });
});
