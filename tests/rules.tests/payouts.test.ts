import { describe, expect, it } from "vitest";
import { chapaSplitValue, feeSantim, formatFeePercent, lastFour, parsePayoutAccount, readFeeBasisPoints } from "@/lib/payouts/rules";

describe("readFeeBasisPoints", () => {
  it("defaults to 5% and reads whole or two-decimal percentages", () => {
    expect(readFeeBasisPoints({})).toBe(500);
    expect(readFeeBasisPoints({ MEDA_FEE_PERCENT: "0" })).toBe(0);
    expect(readFeeBasisPoints({ MEDA_FEE_PERCENT: " 7.5 " })).toBe(750);
    expect(readFeeBasisPoints({ MEDA_FEE_PERCENT: "12.25" })).toBe(1225);
    expect(readFeeBasisPoints({ MEDA_FEE_PERCENT: "100" })).toBe(10_000);
  });

  it("refuses anything that isn't a percentage from 0 to 100", () => {
    for (const bad of ["5%", "-1", "abc", "0.125", "101"]) {
      expect(() => readFeeBasisPoints({ MEDA_FEE_PERCENT: bad })).toThrow("MEDA_FEE_PERCENT");
    }
  });
});

describe("fees", () => {
  it("takes the fee to the nearest santim, and gives Chapa the fraction", () => {
    expect(feeSantim(15000, 500)).toBe(750);
    expect(feeSantim(333, 500)).toBe(17);
    expect(feeSantim(15000, 0)).toBe(0);
    expect(() => feeSantim(1.5, 500)).toThrow(RangeError);
    expect(() => feeSantim(100, 10_001)).toThrow(RangeError);
    expect(chapaSplitValue(500)).toBe(0.05);
    expect(chapaSplitValue(750)).toBe(0.075);
    expect(formatFeePercent(500)).toBe("5%");
    expect(formatFeePercent(750)).toBe("7.5%");
    expect(formatFeePercent(1225)).toBe("12.25%");
  });
});

describe("parsePayoutAccount", () => {
  const banks = new Set(["128", "656"]);

  it("cleans the details a host typed", () => {
    expect(parsePayoutAccount({ bankCode: "128", accountName: "  Abebe   Bikila ", accountNumber: "1000 2345-6789" }, banks)).toEqual({
      ok: true,
      input: { bankCode: "128", accountName: "Abebe Bikila", accountNumber: "100023456789" },
    });
  });

  it("names every field that is wrong", () => {
    expect(parsePayoutAccount({ bankCode: "999", accountName: "A", accountNumber: "12ab" }, banks)).toEqual({
      ok: false,
      fields: ["bankCode", "accountName", "accountNumber"],
    });
    expect(parsePayoutAccount({ bankCode: null, accountName: undefined, accountNumber: 5 }, banks)).toMatchObject({ ok: false });
  });

  it("keeps only the last four digits for display", () => {
    expect(lastFour("100023456789")).toBe("6789");
  });
});
