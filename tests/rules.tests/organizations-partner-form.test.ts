import { describe, expect, it } from "vitest";
import { dealValues, parseDeal, parseEmailField, parseNewPartner, PARTNER_LIMITS } from "@/lib/organizations/partner-form";

const GOOD = { name: " Bole pitch ", amountEtb: "5,000.50", period: "month", paidUntil: "", notes: " ", email: " Owner@Pitch.et " };

function form(values: Partial<Record<keyof typeof GOOD, string>> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries({ ...GOOD, ...values })) data.set(key, value);
  return data;
}

describe("partner form", () => {
  it("reads a new partner, trimming words and turning birr into santim", () => {
    expect(parseNewPartner(form())).toEqual({
      ok: true,
      input: { name: "Bole pitch", dealAmountSantim: 500_050, dealPeriod: "month", paidUntil: null, notes: null, email: "owner@pitch.et" },
    });
  });

  it("names every field that is wrong at once", () => {
    const parsed = parseNewPartner(form({ name: "", amountEtb: "0", period: "week", paidUntil: "2026-02-30", notes: "x".repeat(PARTNER_LIMITS.notesMax + 1), email: "" }));
    expect(parsed).toEqual({
      ok: false,
      errors: { name: "required", amountEtb: "amount", period: "period", paidUntil: "date", notes: "too-long", email: "required" },
    });
  });

  it("refuses amounts that aren't money or are too large, and long names", () => {
    for (const amountEtb of ["", "-5", "abc", "1.234", String(PARTNER_LIMITS.amountMaxEtb + 1)]) {
      expect(parseDeal(form({ amountEtb }))).toEqual({ ok: false, errors: { amountEtb: "amount" } });
    }
    expect(parseDeal(form({ name: "x".repeat(PARTNER_LIMITS.nameMax + 1) }))).toEqual({ ok: false, errors: { name: "too-long" } });
    expect(parseEmailField(form({ email: "owner" }))).toEqual({ ok: false, errors: { email: "email" } });
  });

  it("shows a saved deal in a way that reads back the same", () => {
    const deal = { name: "Bole pitch", dealAmountSantim: 500_050, dealPeriod: "year", paidUntil: "2027-01-22", notes: "Call Sara" } as const;
    expect(parseDeal(form(dealValues(deal)))).toEqual({ ok: true, input: deal });
  });
});
