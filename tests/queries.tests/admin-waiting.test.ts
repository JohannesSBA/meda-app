// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { countWaiting } from "@/lib/admin/waiting";
import type { Database } from "@/lib/db/client";
import { eventReports, events, hostPayouts, payments, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";

const NOW = new Date("2026-12-18T10:00:00Z");
const run = (values: Partial<NewEventRow> = {}): NewEventRow => ({
  title: "Sunday run",
  kind: "Group run",
  venue: "Meskel Square",
  area: "Kirkos",
  latitude: 9.01,
  longitude: 38.76,
  startsAt: NOW,
  durationMinutes: 60,
  priceSantim: 15000,
  capacity: 10,
  ...values,
});

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

describe("countWaiting", () => {
  it("is zero everywhere when nothing waits", async () => {
    expect(await countWaiting(db)).toEqual({ refunds: 0, payouts: 0, reports: 0, reviews: 0 });
  });

  it("counts only what still needs an answer, and an event with two reports once", async () => {
    const [a, b] = await db
      .insert(events)
      .values([run(), run(), run({ reviewHeldAt: NOW }), run({ reviewHeldAt: NOW, cancelledAt: NOW })])
      .returning({ id: events.id });
    const payment = { eventId: a.id, amountSantim: 15000, spots: 1, payerEmail: "g@example.com" };
    await db.insert(payments).values([
      { ...payment, txRef: "meda-1", status: "refund_due" },
      { ...payment, txRef: "meda-2", status: "refund_pending" },
      { ...payment, txRef: "meda-3", status: "refunded" },
      { ...payment, txRef: "meda-4", status: "paid" },
    ]);
    const payout = { amountSantim: 1000, feeSantim: 0, dueAt: NOW };
    await db.insert(hostPayouts).values([
      { ...payout, eventId: a.id, status: "review", reviewReason: "few-check-ins" },
      { ...payout, eventId: b.id, status: "due" },
    ]);
    const report = { reason: "fake" as const, reporterBooked: false };
    await db.insert(eventReports).values([
      { ...report, eventId: a.id },
      { ...report, eventId: a.id },
      { ...report, eventId: b.id, dismissedAt: NOW },
    ]);
    expect(await countWaiting(db)).toEqual({ refunds: 2, payouts: 1, reports: 1, reviews: 1 });
  });
});
