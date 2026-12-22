import { describe, expect, it } from "vitest";
import { decideReport, parseReportInput, readReportPolicy, REPORT_NOTE_MAX, shouldPauseSales } from "@/lib/reports/rules";

const policy = { pauseThreshold: 3, perDay: 5 };
const event = { organizerId: "host", organizationId: null, visibility: "public" as const, cancelledAt: null };

describe("readReportPolicy", () => {
  it("defaults to 3 reports to pause and 5 reports a day", () => {
    expect(readReportPolicy({})).toEqual({ pauseThreshold: 3, perDay: 5 });
    expect(readReportPolicy({ MEDA_REPORT_PAUSE_THRESHOLD: " ", MEDA_REPORTS_PER_DAY: "" })).toEqual({ pauseThreshold: 3, perDay: 5 });
  });

  it("reads both settings and refuses anything but a whole number of at least 1", () => {
    expect(readReportPolicy({ MEDA_REPORT_PAUSE_THRESHOLD: "2", MEDA_REPORTS_PER_DAY: "10" })).toEqual({ pauseThreshold: 2, perDay: 10 });
    expect(() => readReportPolicy({ MEDA_REPORT_PAUSE_THRESHOLD: "0" })).toThrow(/MEDA_REPORT_PAUSE_THRESHOLD/);
    expect(() => readReportPolicy({ MEDA_REPORTS_PER_DAY: "2.5" })).toThrow(/MEDA_REPORTS_PER_DAY/);
  });
});

describe("parseReportInput", () => {
  it("keeps a known reason and a trimmed note, cut to the limit", () => {
    expect(parseReportInput("fake", "  No venue at this address  ")).toEqual({ reason: "fake", note: "No venue at this address" });
    expect(parseReportInput("other", "x".repeat(REPORT_NOTE_MAX + 20))?.note).toHaveLength(REPORT_NOTE_MAX);
  });

  it("treats a blank note as none and refuses unknown reasons", () => {
    expect(parseReportInput("unsafe", "   ")).toEqual({ reason: "unsafe", note: null });
    expect(parseReportInput("unsafe", null)).toEqual({ reason: "unsafe", note: null });
    expect(parseReportInput("rude", "note")).toBeNull();
    expect(parseReportInput(null, "note")).toBeNull();
  });
});

describe("decideReport", () => {
  const base = { event, userId: "guest", reporterBooked: false, alreadyReported: false, reportsToday: 0, policy };

  it("lets anyone but the host report a live event once", () => {
    expect(decideReport(base)).toEqual({ ok: true });
    expect(decideReport({ ...base, userId: "host" })).toEqual({ ok: false, reason: "host" });
    expect(decideReport({ ...base, alreadyReported: true })).toEqual({ ok: false, reason: "already-reported" });
  });

  it("refuses unknown and cancelled events, and more than the day's limit", () => {
    expect(decideReport({ ...base, event: null })).toEqual({ ok: false, reason: "not-found" });
    expect(decideReport({ ...base, event: { ...event, cancelledAt: new Date() } })).toEqual({ ok: false, reason: "cancelled" });
    expect(decideReport({ ...base, reportsToday: 4 })).toEqual({ ok: true });
    expect(decideReport({ ...base, reportsToday: 5 })).toEqual({ ok: false, reason: "too-many" });
  });

  it("lets only guests who booked report a private event, and tells others there's no such event (MED-19)", () => {
    const hidden = { ...event, visibility: "private" as const };
    expect(decideReport({ ...base, event: hidden })).toEqual({ ok: false, reason: "not-found" });
    expect(decideReport({ ...base, event: hidden, reporterBooked: true })).toEqual({ ok: true });
    expect(decideReport({ ...base, event: { ...event, visibility: "link" } })).toEqual({ ok: true });
  });

  it("needs the reporter's id", () => {
    expect(() => decideReport({ ...base, userId: "" })).toThrow();
  });
});

describe("shouldPauseSales", () => {
  it("pauses at the threshold", () => {
    expect(shouldPauseSales(2, policy)).toBe(false);
    expect(shouldPauseSales(3, policy)).toBe(true);
  });
});
