import { describe, expect, it } from "vitest";
import { HAND_BOOKING_LIMITS, parseHandBooking, parseSpots } from "@/lib/bookings/hand-form";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("parseHandBooking", () => {
  it("needs only a name and spots", () => {
    expect(parseHandBooking(form({ name: " Kebede ", spots: "3", phone: " ", email: "", notes: "" }))).toEqual({ ok: true, spots: 3, contact: { name: "Kebede", phone: null, email: null, notes: null } });
  });

  it("tidies the rest", () => {
    const parsed = parseHandBooking(form({ name: "Almaz", spots: "1", phone: "0911 23 45 67", email: " Almaz@Example.com ", notes: " pays late " }));
    expect(parsed).toEqual({ ok: true, spots: 1, contact: { name: "Almaz", phone: "+251911234567", email: "almaz@example.com", notes: "pays late" } });
  });

  it("marks every field that is wrong", () => {
    expect(parseHandBooking(form({ name: " ", spots: "0", phone: "12", email: "nope", notes: "x".repeat(HAND_BOOKING_LIMITS.notesMax + 1) }))).toEqual({
      ok: false,
      errors: { name: true, spots: true, phone: true, email: true, notes: true },
    });
    expect(parseHandBooking(form({ name: "x".repeat(HAND_BOOKING_LIMITS.nameMax + 1), spots: "1" }))).toEqual({ ok: false, errors: { name: true } });
  });
});

it.each([["2", 2], [" 12 ", 12], ["0", null], ["-1", null], ["1.5", null], ["1e3", null], ["", null], [null, null]])("reads %j spots as %s", (typed, spots) => {
  expect(parseSpots(typed)).toBe(spots);
});
