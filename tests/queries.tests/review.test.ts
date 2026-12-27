// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, hostPayoutAccounts, organizationContacts, organizations } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import { clearReview, countPaidGuests, holdForReview, listEventsInReview, loadListingFacts } from "@/lib/review/queries";
import { DEFAULT_REVIEW_POLICY } from "@/lib/review/rules";

let db: Database;
let close: () => Promise<void>;
const now = new Date("2026-12-19T12:00:00Z");
const HOUR = 60 * 60 * 1000;
const policy = DEFAULT_REVIEW_POLICY;
const base = {
  title: "Run club",
  kind: "run-club",
  venue: "Meskel Square",
  area: "Kirkos",
  latitude: 9.01,
  longitude: 38.76,
  startsAt: new Date("2026-12-27T05:00:00Z"),
  durationMinutes: 60,
  priceSantim: 20000,
  capacity: 20,
};
const account = (userId: string, accountName: string, last4 = "1234") => ({
  userId,
  chapaSubaccountId: `sub-${userId}`,
  bankCode: "946",
  bankName: "Commercial Bank of Ethiopia",
  accountName,
  accountLast4: last4,
});

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "hc-paid", "lf-twin", "hc-held", "lf-other-digits", "lf-other-name");
});
afterAll(async () => {
  await close();
});

describe("loadListingFacts", () => {
  it("reads the host's age, verification, recent paid events and payout lookalikes", async () => {
    await addPeople(db, { ...person("lf-host", "Abebe Kebede"), createdAt: new Date("2026-12-17T00:00:00Z") });
    await db.insert(hostPayoutAccounts).values([
      account("lf-host", "ABEBE KEBEDE TESFAYE"),
      account("lf-twin", "abebe kebede  tesfaye"),
      account("lf-other-digits", "ABEBE KEBEDE TESFAYE", "9999"),
      account("lf-other-name", "TIRUNESH DIBABA", "1234"),
    ]);
    await db.insert(events).values([
      { ...base, organizerId: "lf-host", createdAt: new Date(now.getTime() - 2 * HOUR) },
      { ...base, organizerId: "lf-host", priceSantim: 0, createdAt: new Date(now.getTime() - HOUR) },
      { ...base, organizerId: "lf-host", createdAt: new Date(now.getTime() - 30 * HOUR) },
    ]);
    expect(await loadListingFacts(db, { hostId: "lf-host", now, policy })).toEqual({
      hostSince: new Date("2026-12-17T00:00:00Z"),
      verified: false,
      // One paid event in the last day, plus the one being put on sale.
      recentPaidEvents: 2,
      sharedPayoutAccount: true,
    });
    expect(await loadListingFacts(db, { hostId: "lf-other-name", now, policy })).toMatchObject({ recentPaidEvents: 1, sharedPayoutAccount: false });
    await db.update(hostPayoutAccounts).set({ splitApprovedAt: now }).where(eq(hostPayoutAccounts.userId, "lf-host"));
    expect(await loadListingFacts(db, { hostId: "lf-host", now, policy })).toMatchObject({ verified: true });
  });
});

describe("holding and clearing", () => {
  it("holds once, merges flags, lists the held event with paid guests, and clears it", async () => {
    const [{ id }] = await db.insert(events).values({ ...base, title: "Held run", organizerId: "hc-host" }).returning({ id: events.id });
    await addPeople(db, { ...person("hc-host", "Haile"), createdAt: new Date("2026-12-18T00:00:00Z") });
    const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Pitch", dealAmountSantim: 1, dealPeriod: "month" }).returning({ id: organizations.id });
    const [{ id: contactId }] = await db.insert(organizationContacts).values({ organizationId, name: "Walk-in" }).returning({ id: organizationContacts.id });
    await db.insert(bookings).values([
      // Added by hand (MED-34): paid nothing on Meda.
      { eventId: id, contactId, spots: 1, status: "confirmed" },
      { eventId: id, userId: "hc-paid", spots: 1, status: "confirmed" },
      { eventId: id, userId: "hc-held", spots: 1, status: "pending", holdExpiresAt: new Date(now.getTime() + HOUR) },
    ]);
    expect(await countPaidGuests(db, id)).toBe(1);

    expect(await holdForReview(db, { eventId: id, flags: ["many-paid-events"], now })).toBe(true);
    const later = new Date(now.getTime() + HOUR);
    expect(await holdForReview(db, { eventId: id, flags: ["changed-after-sales"], now: later })).toBe(false);
    const [listed] = await listEventsInReview(db, { limit: 10 });
    expect(listed).toMatchObject({
      eventId: id,
      title: "Held run",
      heldAt: now,
      flags: ["many-paid-events", "changed-after-sales"],
      hostName: "Haile",
      hostSince: new Date("2026-12-18T00:00:00Z"),
      paidGuests: 1,
    });

    // Guests who pay the partner directly paid nothing on Meda either (MED-35).
    await db.update(events).set({ organizationId, payment: "direct" }).where(eq(events.id, id));
    expect(await countPaidGuests(db, id)).toBe(0);
    expect((await listEventsInReview(db, { limit: 10 }))[0].paidGuests).toBe(0);

    expect(await clearReview(db, id)).toBe(true);
    expect(await clearReview(db, id)).toBe(false);
    expect(await listEventsInReview(db, { limit: 10 })).toEqual([]);
    // The flags stay on the row for the record; a new hold starts fresh.
    expect((await db.select({ flags: events.reviewFlags }).from(events).where(eq(events.id, id)))[0].flags).toEqual(["many-paid-events", "changed-after-sales"]);
    expect(await holdForReview(db, { eventId: id, flags: ["shared-payout-account"], now: later })).toBe(true);
    expect((await listEventsInReview(db, { limit: 10 }))[0]).toMatchObject({ flags: ["shared-payout-account"], heldAt: later });
  });

  it("leaves cancelled events off the list", async () => {
    const [{ id }] = await db.insert(events).values({ ...base, title: "Cancelled run", organizerId: "hc-host", cancelledAt: now }).returning({ id: events.id });
    await holdForReview(db, { eventId: id, flags: ["many-paid-events"], now });
    expect((await listEventsInReview(db, { limit: 10 })).map((event) => event.title)).not.toContain("Cancelled run");
  });
});
