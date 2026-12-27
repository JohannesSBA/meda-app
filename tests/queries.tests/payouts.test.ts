// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, hostPayoutAccounts, payments } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { eventEarnings, findPayoutAccount, savePayoutAccount } from "@/lib/payouts/queries";

const NOW = new Date("2026-12-18T10:00:00Z");
let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "host");
});

afterAll(async () => {
  await close();
});

describe("payout accounts", () => {
  it("saves a host's account and replaces it when they add another, which needs approving again", async () => {
    expect(await findPayoutAccount(db, "host")).toBeNull();
    const account = { userId: "host", chapaSubaccountId: "sub-1", bankCode: "128", bankName: "CBE", accountName: "Abebe Bikila", accountLast4: "6789" };
    expect(await savePayoutAccount(db, { ...account, now: NOW })).toEqual({ replaced: false });
    expect(await findPayoutAccount(db, "host")).toMatchObject({ ...account, createdAt: NOW, updatedAt: NOW });

    expect(await findPayoutAccount(db, "host")).toMatchObject({ splitApprovedAt: null, replacedAt: null });
    await db.update(hostPayoutAccounts).set({ splitApprovedAt: NOW, splitApprovedBy: "admin" });
    const later = new Date("2026-12-19T10:00:00Z");
    await savePayoutAccount(db, { ...account, chapaSubaccountId: "sub-2", bankCode: "855", bankName: "telebirr", accountLast4: "1111", now: later });
    expect(await findPayoutAccount(db, "host")).toMatchObject({ chapaSubaccountId: "sub-2", bankName: "telebirr", accountLast4: "1111", createdAt: NOW, updatedAt: later, replacedAt: later, splitApprovedAt: null, splitApprovedBy: null });
    await expect(findPayoutAccount(db, "")).rejects.toThrow("needs the host's id");
  });
});

describe("eventEarnings", () => {
  it("adds up paid money, Meda's fee, the host's share, what Meda holds for them, and refunds apart", async () => {
    const [{ id: eventId }] = await db
      .insert(events)
      .values({
        title: "Sunday run club",
        kind: "Run club",
        venue: "Meskel Square",
        area: "Kirkos",
        latitude: 9.0107,
        longitude: 38.7613,
        startsAt: new Date("2026-12-20T04:00:00Z"),
        durationMinutes: 90,
        priceSantim: 15000,
        capacity: 10,
        organizerId: "host",
      })
      .returning({ id: events.id });
    expect(await eventEarnings(db, eventId)).toEqual({ paidSantim: 0, feeSantim: 0, hostSantim: 0, owedByMedaSantim: 0, refundsSantim: 0, refundedSantim: 0 });

    const base = { eventId, amountSantim: 15000, spots: 1, medaFeeSantim: 750 };
    await db.insert(payments).values([
      { ...base, txRef: "meda-a", status: "paid", payoutSubaccountId: "sub-1" },
      { ...base, txRef: "meda-b", status: "paid", payoutSubaccountId: null },
      { ...base, txRef: "meda-c", status: "refund_due", payoutSubaccountId: "sub-1" },
      { ...base, txRef: "meda-d", status: "refunded" },
      { ...base, txRef: "meda-e", status: "initialized" },
      { ...base, txRef: "meda-f", status: "failed" },
    ]);

    expect(await eventEarnings(db, eventId)).toEqual({
      paidSantim: 30000,
      feeSantim: 1500,
      hostSantim: 28500,
      owedByMedaSantim: 14250,
      // Still owed back: only meda-c. meda-d is already back with its guest.
      refundsSantim: 15000,
      refundedSantim: 15000,
    });
  });

  it("adds up past what a 32-bit number holds, for a very large event", async () => {
    const [{ id: eventId }] = await db
      .insert(events)
      .values({
        title: "Stadium concert",
        kind: "Concert",
        venue: "Addis Ababa Stadium",
        area: "Kirkos",
        latitude: 9.0107,
        longitude: 38.7613,
        startsAt: new Date("2026-12-20T15:00:00Z"),
        durationMinutes: 180,
        priceSantim: 2_000_000_000,
        capacity: 10,
        organizerId: "host",
      })
      .returning({ id: events.id });
    const base = { eventId, amountSantim: 2_000_000_000, spots: 1, medaFeeSantim: 100_000_000, status: "paid" as const };
    await db.insert(payments).values([
      { ...base, txRef: "meda-big-1" },
      { ...base, txRef: "meda-big-2" },
    ]);

    expect(await eventEarnings(db, eventId)).toMatchObject({ paidSantim: 4_000_000_000, feeSantim: 200_000_000, hostSantim: 3_800_000_000, owedByMedaSantim: 3_800_000_000 });
  });
});
