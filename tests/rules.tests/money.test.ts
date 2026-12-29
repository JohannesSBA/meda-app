import { describe, expect, it } from "vitest";
import { moneyKind, moneyTotals, moneyValues, monthPeriod, parseMoneyEntry, type MoneyValues } from "@/lib/money/rules";

const NOW = new Date("2026-12-24T22:00:00Z"); // Already December 25 in Addis Ababa.
const VALUES: MoneyValues = { category: "water", amount: "800.50", day: "2026-12-25", method: "cash", spaceId: "", note: "" };
const parse = (values: Partial<MoneyValues>, kind: "expense" | "income" = "expense") => parseMoneyEntry(kind, { ...VALUES, ...values }, NOW);

describe("the form", () => {
  it("reads an expense, with or without a pitch and a note", () => {
    expect(parse({})).toEqual({ ok: true, entry: { kind: "expense", category: "water", amountSantim: 80_050, method: "cash", day: "2026-12-25", spaceId: null, note: null } });
    expect(parse({ spaceId: "p1", note: "Tank" })).toMatchObject({ entry: { spaceId: "p1", note: "Tank" } });
  });

  it("takes only categories of its own kind", () => {
    expect(parse({ category: "tournaments" })).toEqual({ ok: false, errors: { category: true } });
    expect(parse({ category: "tournaments" }, "income")).toMatchObject({ ok: true });
    expect(parse({ category: "salaries" }, "income")).toMatchObject({ ok: false });
  });

  it("names every field that is wrong", () => {
    expect(parse({ category: "", amount: "0", day: "2026-12-26", method: "gold", note: "x".repeat(201) })).toEqual({ ok: false, errors: { category: true, amount: true, day: true, method: true, note: true } });
    for (const day of ["", "2026-02-30", "2024-01-01"]) expect(parse({ day })).toEqual({ ok: false, errors: { day: true } });
    for (const amount of ["", "-5", "1e3", "999999999"]) expect(parse({ amount })).toEqual({ ok: false, errors: { amount: true } });
  });

  it("trims what was typed", () => {
    const formData = new FormData();
    formData.set("amount", " 5 ");
    expect(moneyValues(formData)).toEqual({ category: "", amount: "5", day: "", method: "", spaceId: "", note: "" });
    expect([moneyKind("income"), moneyKind("gift"), moneyKind(undefined)]).toEqual(["income", null, null]);
  });
});

it("adds up a month, which can end below nothing", () => {
  const entries = [{ kind: "expense", amountSantim: 700 }, { kind: "income", amountSantim: 100 }, { kind: "expense", amountSantim: 50 }] as const;
  expect(moneyTotals(500, entries)).toEqual({ bookingsSantim: 500, incomeSantim: 100, expensesSantim: 750, leftSantim: -150 });
});

it("runs a month from midnight to midnight in Addis Ababa", () => {
  expect(monthPeriod("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01", startsAt: new Date("2026-11-30T21:00:00Z"), endsAt: new Date("2026-12-31T21:00:00Z") });
  expect(() => monthPeriod("2026-13")).toThrow(RangeError);
});
