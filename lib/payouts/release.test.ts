import { describe, expect, it } from "vitest";
import { decidePayout, eventEndsAt, hasEnoughCheckIns, hostPayoutStage, payoutDueAt, readPayoutPolicy, type PayoutFacts } from "@/lib/payouts/release";

const policy = { delayHours: 72, minCheckInPercent: 30 };
const startsAt = new Date("2026-12-20T04:00:00Z");
const ends = new Date("2026-12-20T05:30:00Z");
const due = new Date("2026-12-23T05:30:00Z");
const facts = (overrides: Partial<PayoutFacts> = {}): PayoutFacts => ({
  event: { startsAt, durationMinutes: 90, cancelledAt: null },
  owedSantim: 28500,
  paidSpots: 10,
  checkedInSpots: 8,
  inReview: false,
  openBookedReports: 0,
  hostBanned: false,
  salesPaused: false,
  ...overrides,
});

describe("readPayoutPolicy", () => {
  it("defaults to 72 hours and 30% of paid spots checked in", () => {
    expect(readPayoutPolicy({})).toEqual({ delayHours: 72, minCheckInPercent: 30 });
    expect(readPayoutPolicy({ MEDA_PAYOUT_DELAY_HOURS: "48", MEDA_PAYOUT_MIN_CHECK_IN_PERCENT: " 50 " })).toEqual({ delayHours: 48, minCheckInPercent: 50 });
  });

  it("throws on a typo instead of paying early", () => {
    expect(() => readPayoutPolicy({ MEDA_PAYOUT_DELAY_HOURS: "72h" })).toThrow("MEDA_PAYOUT_DELAY_HOURS");
    expect(() => readPayoutPolicy({ MEDA_PAYOUT_MIN_CHECK_IN_PERCENT: "101" })).toThrow("from 0 to 100");
  });
});

describe("when a payout is due", () => {
  it("is the event's end plus the wait", () => {
    expect(eventEndsAt({ startsAt, durationMinutes: 90 })).toEqual(ends);
    expect(payoutDueAt({ startsAt, durationMinutes: 90 }, policy)).toEqual(due);
  });
});

describe("decidePayout", () => {
  it("waits until the due time, then pays when enough people were checked in", () => {
    expect(decidePayout(facts(), new Date(due.getTime() - 1), policy)).toEqual({ kind: "wait", dueAt: due });
    expect(decidePayout(facts(), due, policy)).toEqual({ kind: "due", dueAt: due });
  });

  it("sends it to an admin when almost nobody was checked in, or the host is banned", () => {
    expect(decidePayout(facts({ checkedInSpots: 2 }), due, policy)).toEqual({ kind: "review", reason: "few-check-ins", dueAt: due });
    expect(decidePayout(facts({ paidSpots: 0, checkedInSpots: 0 }), due, policy)).toEqual({ kind: "review", reason: "few-check-ins", dueAt: due });
    expect(decidePayout(facts({ hostBanned: true }), due, policy)).toEqual({ kind: "review", reason: "host-banned", dueAt: due });
    expect(decidePayout(facts({ salesPaused: true }), due, policy)).toEqual({ kind: "review", reason: "reported", dueAt: due });
    expect(decidePayout(facts({ openBookedReports: 1 }), due, policy)).toEqual({ kind: "review", reason: "reported", dueAt: due });
    expect(decidePayout(facts({ inReview: true }), due, policy)).toEqual({ kind: "review", reason: "in-review", dueAt: due });
  });

  it("never pays the host for a cancelled event, and does nothing when Meda holds nothing", () => {
    expect(decidePayout(facts({ event: { startsAt, durationMinutes: 90, cancelledAt: ends } }), ends, policy)).toEqual({ kind: "cancelled" });
    expect(decidePayout(facts({ owedSantim: 0 }), due, policy)).toEqual({ kind: "nothing" });
    expect(decidePayout(facts({ owedSantim: 0, event: { startsAt, durationMinutes: 90, cancelledAt: ends } }), due, policy)).toEqual({ kind: "nothing" });
  });
});

describe("hasEnoughCheckIns", () => {
  it("counts exactly the bar as enough", () => {
    expect(hasEnoughCheckIns({ paidSpots: 10, checkedInSpots: 3 }, policy)).toBe(true);
    expect(hasEnoughCheckIns({ paidSpots: 10, checkedInSpots: 2 }, policy)).toBe(false);
    expect(hasEnoughCheckIns({ paidSpots: 3, checkedInSpots: 1 }, policy)).toBe(true);
  });
});

describe("hostPayoutStage", () => {
  const event = { startsAt, durationMinutes: 90, cancelledAt: null };
  it("works out the due date before Meda has decided, and nothing when nothing is held", () => {
    expect(hostPayoutStage(null, event, 9500, policy)).toEqual({ kind: "held", dueAt: due });
    expect(hostPayoutStage(null, event, 0, policy)).toBeNull();
    expect(hostPayoutStage(null, { ...event, cancelledAt: ends }, 9500, policy)).toEqual({ kind: "cancelled" });
  });

  it("follows the recorded payout once there is one", () => {
    expect(hostPayoutStage({ status: "review", paidAt: null }, event, 9500, policy)).toEqual({ kind: "review" });
    expect(hostPayoutStage({ status: "sending", paidAt: null }, event, 9500, policy)).toEqual({ kind: "due" });
    expect(hostPayoutStage({ status: "paid", paidAt: due }, event, 0, policy)).toEqual({ kind: "paid", paidAt: due });
    expect(() => hostPayoutStage({ status: "paid", paidAt: null }, event, 0, policy)).toThrow("paidAt");
  });
});
