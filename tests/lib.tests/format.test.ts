import { describe, expect, it } from "vitest";
import {
  dayKey,
  formatDay,
  formatDayRange,
  formatEthiopianDay,
  formatEthiopianMonths,
  formatEtb,
  formatHour,
  formatLongDate,
  formatShortDate,
  formatMonthYear,
  formatShortWeekday,
  formatTime,
  formatTimeRange,
  formatTotal,
  formatNamedDay,
  formatWeekday,
} from "@/lib/format";

it("writes a total, which can be nothing or less", () => {
  expect([0, 1_250_050, -50_000].map((santim) => formatTotal(santim))).toEqual(["0 ETB", "12,500.50 ETB", "−500 ETB"]);
  expect(formatTotal(0, "am")).toBe("0 ብር");
  expect(() => formatTotal(0.5)).toThrow(RangeError);
});

describe("formatEtb", () => {
  it("drops decimals for whole birr", () => {
    expect(formatEtb(15000)).toBe("150 ETB");
  });

  it("keeps two decimals when there are santim", () => {
    expect(formatEtb(15050)).toBe("150.50 ETB");
    expect(formatEtb(5)).toBe("0.05 ETB");
  });

  it("groups thousands", () => {
    expect(formatEtb(1_250_000)).toBe("12,500 ETB");
  });

  it("calls zero free", () => {
    expect(formatEtb(0)).toBe("Free");
  });

  it("rejects negative or fractional santim", () => {
    expect(() => formatEtb(-1)).toThrow(RangeError);
    expect(() => formatEtb(10.5)).toThrow(RangeError);
  });
});

describe("times in Addis Ababa", () => {
  // 13:00 UTC is 4:00 PM in Addis Ababa (UTC+3, no daylight saving).
  const saturdayAfternoon = "2026-12-19T13:00:00Z";

  it("formats the time in EAT", () => {
    expect(formatTime(saturdayAfternoon)).toBe("4:00 PM");
  });

  it("can format in another zone", () => {
    expect(formatTime(saturdayAfternoon, "en", "UTC")).toBe("1:00 PM");
  });

  it("formats a range", () => {
    expect(formatTimeRange(saturdayAfternoon, 90)).toMatch(/^4:00\s*–\s*5:30\sPM$/);
  });

  it("names the weekday", () => {
    expect(formatWeekday(saturdayAfternoon)).toBe("Saturday");
    expect(formatShortWeekday(saturdayAfternoon)).toBe("Sat");
  });

  it("puts a late UTC evening on the next Addis day", () => {
    // 22:30 UTC Friday is 1:30 AM Saturday in Addis Ababa.
    expect(dayKey("2026-12-18T22:30:00Z")).toBe("2026-12-19");
    expect(formatWeekday("2026-12-18T22:30:00Z")).toBe("Saturday");
  });

  it("formats a short date with the weekday", () => {
    expect(formatShortDate(saturdayAfternoon)).toBe("Sat, Dec 19");
    expect(formatShortDate("2026-12-18T22:30:00Z")).toBe("Sat, Dec 19");
  });

  it("names the month and year, on the Addis side of midnight", () => {
    expect(formatMonthYear(saturdayAfternoon)).toBe("December 2026");
    expect(formatMonthYear("2026-12-31T22:00:00Z")).toBe("January 2027");
  });

  it("writes a full date, on the Addis side of midnight", () => {
    expect(formatLongDate(saturdayAfternoon)).toBe("December 19, 2026");
    expect(formatLongDate("2026-12-31T22:00:00Z")).toBe("January 1, 2027");
  });
});

describe("in Amharic", () => {
  const saturdayAfternoon = "2026-12-19T13:00:00Z";

  it("writes prices in birr, and free as ነጻ", () => {
    expect(formatEtb(0, "am")).toBe("ነጻ");
    expect(formatEtb(15000, "am")).toBe("150 ብር");
    expect(formatEtb(15050, "am")).toBe("150.50 ብር");
  });

  it("writes dates and times in Ethiopic script, on the same Addis Ababa clock", () => {
    expect(formatTime(saturdayAfternoon, "am")).toBe("4:00 ከሰዓት");
    expect(formatTimeRange(saturdayAfternoon, 90, "am")).toBe("4:00 – 5:30 ከሰዓት");
    expect(formatShortDate(saturdayAfternoon, "am")).toBe("ቅዳሜ፣ ዲሴም 19");
    expect(formatWeekday(saturdayAfternoon, "am")).toBe("ቅዳሜ");
    expect(formatShortWeekday(saturdayAfternoon, "am")).toBe("ቅዳሜ");
    expect(formatMonthYear(saturdayAfternoon, "am")).toBe("ዲሴምበር 2026");
    expect(formatLongDate(saturdayAfternoon, "am")).toBe("19 ዲሴምበር 2026");
  });
});

describe("formatDay", () => {
  it("shows a calendar day as written, whatever the time zone", () => {
    expect(formatDay("2027-01-01")).toBe("Jan 1, 2027");
    expect(formatDay("2026-12-31", "am")).toMatch(/31.*2026|2026.*31/);
  });
});

describe("formatNamedDay", () => {
  it("names the day in full, without the year", () => {
    expect(formatNamedDay("2026-12-18")).toBe("Friday, Dec 18");
  });
});

describe("formatDayRange", () => {
  it("names what the two days share once", () => {
    expect(formatDayRange("2026-12-21", "2026-12-27")).toMatch(/^Dec 21\s–\s27, 2026$/);
    expect(formatDayRange("2026-12-28", "2027-01-03")).toMatch(/^Dec 28, 2026\s–\sJan 3, 2027$/);
  });
});

describe("formatHour", () => {
  it("names a whole hour", () => {
    expect([0, 8, 12, 20].map((hour) => formatHour(hour))).toEqual(["12 AM", "8 AM", "12 PM", "8 PM"]);
  });
});

describe("Ethiopian dates", () => {
  it("converts a day, through the short thirteenth month and the new year", () => {
    expect(formatEthiopianDay("2026-12-23")).toBe("Tahsas 14");
    expect(formatEthiopianDay("2026-09-10")).toBe("Pagumen 5");
    expect(formatEthiopianDay("2026-09-11")).toBe("Meskerem 1");
    // The year before a Gregorian leap year has a sixth day in the thirteenth month.
    expect(formatEthiopianDay("2027-09-11")).toBe("Pagumen 6");
    expect(formatEthiopianDay("2026-12-23", "am")).toBe("ታኅሣሥ 14");
  });

  it("names the months a stretch of days spans, without the era", () => {
    expect(formatEthiopianMonths("2026-12-21", "2026-12-27")).toBe("Tahsas 2019");
    expect(formatEthiopianMonths("2026-12-01", "2026-12-31")).toBe("Hedar – Tahsas 2019");
    expect(formatEthiopianMonths("2026-09-01", "2026-09-30")).toBe("Nehasse 2018 – Meskerem 2019");
    expect(formatEthiopianMonths("2026-12-01", "2026-12-31", "am")).toBe("ኅዳር – ታኅሣሥ 2019");
  });
});
