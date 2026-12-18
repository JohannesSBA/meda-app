import { describe, expect, it } from "vitest";
import { addisAbabaDate, addisAbabaToUtc } from "@/lib/time";

describe("addisAbabaToUtc", () => {
  it("subtracts three hours, across midnight too", () => {
    expect(addisAbabaToUtc("2026-12-19", "16:00")?.toISOString()).toBe("2026-12-19T13:00:00.000Z");
    expect(addisAbabaToUtc("2026-12-19", "01:30")?.toISOString()).toBe("2026-12-18T22:30:00.000Z");
  });

  it("refuses dates and times that don't exist or aren't shaped right", () => {
    for (const [date, time] of [
      ["2026-02-30", "10:00"],
      ["2026-13-01", "10:00"],
      ["2026-12-19", "24:00"],
      ["2026-12-19", "9:00"],
      ["19/12/2026", "10:00"],
      ["", ""],
    ]) {
      expect(addisAbabaToUtc(date, time), `${date} ${time}`).toBeNull();
    }
  });
});

describe("addisAbabaDate", () => {
  it("is the local date, which runs three hours ahead of UTC", () => {
    expect(addisAbabaDate(new Date("2026-12-18T20:59:00Z"))).toBe("2026-12-18");
    expect(addisAbabaDate(new Date("2026-12-18T21:00:00Z"))).toBe("2026-12-19");
  });
});
