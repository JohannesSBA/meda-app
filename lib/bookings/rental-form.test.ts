import { describe, expect, it } from "vitest";
import { parseNewRental, parseRental, rentalPrice } from "@/lib/bookings/rental-form";

const NOW = new Date("2026-12-22T12:00:00Z");
const SPACE = "00000000-0000-4000-8000-000000000005";
const VALID = { spaceId: SPACE, date: "2026-12-25", time: "18:00", minutes: "90", price: "2250", name: "Kebede", phone: "0911234567", method: "", paid: "" };

function form(changes: Partial<typeof VALID> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries({ ...VALID, ...changes })) data.set(key, value);
  return data;
}

const errorsOf = (changes: Partial<typeof VALID>) => {
  const parsed = parseNewRental(form(changes), NOW);
  return parsed.ok ? {} : parsed.errors;
};

describe("a new pitch booking", () => {
  it("reads the time in Addis Ababa, the whole price and the guest", () => {
    expect(parseNewRental(form(), NOW)).toEqual({
      ok: true,
      rental: { spaceId: SPACE, startsAt: new Date("2026-12-25T15:00:00Z"), durationMinutes: 90, priceSantim: 225_000 },
      contact: { name: "Kebede", phone: "+251911234567", email: null, notes: null },
      payment: null,
    });
  });

  it("takes a deposit, or the whole price when no amount is typed", () => {
    expect(parseNewRental(form({ method: "cash", paid: "500" }), NOW)).toMatchObject({ payment: { method: "cash", amountSantim: 50_000 } });
    expect(parseNewRental(form({ method: "bank_transfer" }), NOW)).toMatchObject({ payment: { method: "bank_transfer", amountSantim: 225_000 } });
    // An amount without a method was never paid: the field is only there once a method is picked.
    expect(parseNewRental(form({ paid: "500" }), NOW)).toMatchObject({ payment: null });
  });

  it.each<[Partial<typeof VALID>, object]>([
    [{ spaceId: "" }, { spaceId: "required" }],
    [{ date: "2026-02-30" }, { date: "required" }],
    [{ time: "" }, { time: "required" }],
    [{ date: "2026-09-01" }, { date: "too-far-back" }],
    [{ date: "2028-01-01" }, { date: "too-far-ahead" }],
    [{ minutes: "45" }, { minutes: "required" }],
    [{ price: "" }, { price: "required" }],
    [{ price: "-5" }, { price: "invalid" }],
    [{ price: "100001" }, { price: "invalid" }],
    [{ name: " ", phone: "12" }, { name: true, phone: true }],
    [{ method: "cash", paid: "0" }, { paid: "invalid" }],
    [{ method: "cash", paid: "2250.01" }, { paid: "too-much" }],
    [{ method: "cash", price: "0" }, { paid: "nothing-to-pay" }],
  ])("refuses %j", (changes, errors) => {
    expect(errorsOf(changes)).toEqual(errors);
  });

  it("can be written down afterwards, and be free", () => {
    expect(errorsOf({ date: "2026-10-01", price: "0" })).toEqual({});
  });
});

it("lets a changed booking keep a date long past, but not move to another one", () => {
  const startsAt = new Date("2026-06-01T15:00:00Z");
  expect(parseRental(form({ date: "2026-06-01" }), NOW, { startsAt }).ok).toBe(true);
  expect(parseRental(form({ date: "2026-06-02" }), NOW, { startsAt })).toEqual({ ok: false, errors: { date: "too-far-back" } });
});

it.each([[150_000, 60, 150_000], [150_000, 90, 225_000], [100_100, 30, 50_100], [null, 60, null]])("prices %s an hour for %s minutes at %s", (rate, minutes, price) => {
  expect(rentalPrice(rate, minutes)).toBe(price);
});
