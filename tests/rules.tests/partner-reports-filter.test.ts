import { describe, expect, it } from "vitest";
import { parseReportFilter, reportHref } from "@/lib/partner-reports/filter";

const NOW = new Date("2026-12-31T22:00:00Z"); // Already Friday, January 1, 2027 in Addis Ababa.
const PITCH = "11111111-1111-4111-8111-111111111111";
const parse = (params: Record<string, string>) => parseReportFilter(params, NOW);

describe("the days of a report", () => {
  it("are this month, or the ones a choice stands for", () => {
    expect(parse({})).toEqual({ preset: "month", from: "2027-01-01", to: "2027-01-31", spaceId: null });
    expect(parse({ range: "nonsense" }).preset).toBe("month");
    expect(parse({ range: "today" })).toMatchObject({ from: "2027-01-01", to: "2027-01-01" });
    expect(parse({ range: "week" })).toMatchObject({ from: "2026-12-28", to: "2027-01-03" });
    expect(parse({ range: "last_month" })).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("can be picked, in either order and up to a year", () => {
    expect(parse({ from: "2026-12-10", to: "2026-12-01", range: "today" })).toMatchObject({ preset: null, from: "2026-12-01", to: "2026-12-10" });
    expect(parse({ from: "2020-01-01", to: "2026-12-31" })).toMatchObject({ from: "2025-12-31", to: "2026-12-31" });
    expect(parse({ from: "2026-12-10" }).preset).toBe("month");
    expect(parse({ from: "2026-02-30", to: "2026-03-01" }).preset).toBe("month");
  });
});

it("writes the address it was read from", () => {
  const path = "/partner/reports";
  expect(reportHref(path, parse({}))).toBe(path);
  const others: Record<string, string>[] = [{ range: "week", pitch: PITCH }, { from: "2026-12-01", to: "2026-12-10" }];
  for (const params of others) {
    const href = reportHref(path, parse(params));
    expect(parse(Object.fromEntries(new URL(href, "http://meda").searchParams))).toEqual(parse(params));
  }
  expect(reportHref(path, parse({ range: "today" }), { what: "guests" })).toBe(`${path}?range=today&what=guests`);
  expect(parse({ pitch: "nope" }).spaceId).toBeNull();
});
