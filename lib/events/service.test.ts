// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, groupMembers, hostLimits, hostPayoutAccounts, hostPayouts, notifications, payments, userProfiles } from "@/lib/db/schema";
import { createGroup } from "@/lib/groups/queries";
import { createTestDb } from "@/lib/db/test-db";
import { HOST_TERMS_VERSION } from "@/lib/hosts/terms";
import { searchEvents } from "@/lib/events/queries";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
const notifyOwner = vi.hoisted(() => vi.fn());
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() } }));

const { hostEvent, loadEventDetails, loadHostCard } = await import("@/lib/events/service");
const { acceptHostTerms, loadHostTermsAcceptedAt } = await import("@/lib/hosts/service");

const input = {
  title: "Friday night 5-a-side",
  kind: "5-a-side" as const,
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2099-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 10,
};

/** A host who accepted the host terms (issue #87), as Meda first saw them at `since`. */
async function hostWithTerms(userId: string, name: string, since = new Date("2026-11-01T00:00:00Z")) {
  await db.insert(userProfiles).values({ userId, name, createdAt: since, hostTermsVersion: HOST_TERMS_VERSION, hostTermsAcceptedAt: since });
}

function payoutAccount(accountName: string) {
  return { chapaSubaccountId: `sub-${accountName}`, bankCode: "946", bankName: "Commercial Bank of Ethiopia", accountName, accountLast4: "1234" };
}

beforeAll(async () => {
  ({ db, close } = await createTestDb({ enableChapa: true }));
});

afterAll(async () => {
  await close();
});

describe("hostEvent", () => {
  it("stores the event with its host and remembers the host's name", async () => {
    await hostWithTerms("host-1", "Abebe Bikila");
    await db.insert(hostPayoutAccounts).values({ userId: "host-1", ...payoutAccount("ABEBE BIKILA DEMISSIE") });
    const result = await hostEvent({ host: { id: "host-1", name: "Abebe Bikila" }, input, now: new Date("2026-12-18T09:00:00Z") });
    if (!result.ok) throw new Error("expected the event to be stored");

    const details = await loadEventDetails(result.eventId);
    expect(details).toMatchObject({ spotsTaken: 0, event: { ...input, organizerId: "host-1" } });
    expect(await loadHostCard("host-1")).toMatchObject({ name: "Abebe Bikila", eventsHosted: 0 });
  });

  it("keeps nothing when the insert fails", async () => {
    await expect(
      hostEvent({ host: { id: "host-2", name: "Tirunesh" }, input: { ...input, priceSantim: 0, capacity: 0 }, now: new Date() }),
    ).rejects.toThrow();
    expect(await db.select().from(userProfiles).where(eq(userProfiles.userId, "host-2"))).toHaveLength(0);
    expect(await db.select().from(events)).toHaveLength(1);
  });

  it("schedules a group game for organizers only, and tells the other members", async () => {
    const groupId = await createGroup(db, { userId: "org", input: { name: "Bole Lions", kind: "team", area: "Bole" } });
    await db.insert(groupMembers).values([
      { groupId, userId: "member-1" },
      { groupId, userId: "member-2" },
    ]);
    const now = new Date("2026-12-18T09:00:00Z");

    const free = { ...input, priceSantim: 0 };
    expect(await hostEvent({ host: { id: "member-1", name: "Member" }, input: free, now, group: { id: groupId, membersOnly: true } })).toEqual({
      ok: false,
      reason: "not-organizer",
    });

    const result = await hostEvent({ host: { id: "org", name: "Organizer" }, input: free, now, group: { id: groupId, membersOnly: true } });
    if (!result.ok) throw new Error("expected the game to be stored");
    const [game] = await db.select().from(events).where(eq(events.id, result.eventId));
    expect(game).toMatchObject({ groupId, membersOnly: true });
    const told = await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications).where(eq(notifications.eventId, result.eventId));
    expect(told.sort((a, b) => a.userId.localeCompare(b.userId))).toEqual([
      { userId: "member-1", kind: "group_game" },
      { userId: "member-2", kind: "group_game" },
    ]);
    expect((await loadEventDetails(result.eventId))?.groupName).toBe("Bole Lions");
  });
});

describe("hostEvent selling checks (issue #83)", () => {
  const now = new Date("2026-12-18T09:00:00Z");
  const paid = { ...input, capacity: 30, priceSantim: 50000 };

  it("needs the host terms, then a payout account in the host's name, before a paid event, but not a free one", async () => {
    expect(await hostEvent({ host: { id: "seller-1", name: "Almaz Ayana" }, input: paid, now })).toMatchObject({ ok: false, reason: "cannot-sell", errors: { priceEtb: expect.stringMatching(/accept Meda's host terms/) } });
    expect(await hostEvent({ host: { id: "seller-1", name: "Almaz Ayana" }, input: { ...paid, priceSantim: 0 }, now })).toMatchObject({ ok: true });
    await acceptHostTerms({ userId: "seller-1", name: "Almaz Ayana", now });
    expect(await hostEvent({ host: { id: "seller-1", name: "Almaz Ayana" }, input: paid, now })).toMatchObject({ ok: false, reason: "cannot-sell", errors: { priceEtb: expect.stringMatching(/add the bank account/) } });

    await db.insert(hostPayoutAccounts).values({ userId: "seller-1", ...payoutAccount("Meseret Defar") });
    expect(await hostEvent({ host: { id: "seller-1", name: "Almaz Ayana" }, input: paid, now })).toMatchObject({ ok: false, errors: { priceEtb: expect.stringMatching(/doesn't match/) } });
    await db.update(hostPayoutAccounts).set({ accountName: "ALMAZ AYANA ESHETU" }).where(eq(hostPayoutAccounts.userId, "seller-1"));
    expect(await hostEvent({ host: { id: "seller-1", name: "Almaz Ayana" }, input: paid, now })).toMatchObject({ ok: true });
  });

  it("caps a new host across open paid events, grows the cap after a paid-out event, and lifts it for admins' picks", async () => {
    await hostWithTerms("seller-2", "Derartu Tulu");
    await db.insert(hostPayoutAccounts).values({ userId: "seller-2", ...payoutAccount("Derartu Tulu") });
    const host = { id: "seller-2", name: "Derartu Tulu" };
    const first = await hostEvent({ host, input: paid, now });
    if (!first.ok) throw new Error("expected the first paid event");
    // 30 spots on sale; 21 more would pass 50.
    expect(await hostEvent({ host, input: { ...paid, capacity: 21, priceSantim: 100 }, now })).toMatchObject({ ok: false, errors: { capacity: expect.stringMatching(/up to 50 spots.*20 left/) } });
    // 1,500,000 santim on sale; 20 spots at 600 ETB would pass 25,000 ETB.
    expect(await hostEvent({ host, input: { ...paid, capacity: 20, priceSantim: 60000 }, now })).toMatchObject({ ok: false, errors: { priceEtb: expect.stringMatching(/up to 25,000 ETB/) } });

    // Once the first event is paid out it no longer counts as open, and the cap doubles.
    await db.insert(hostPayouts).values({ eventId: first.eventId, hostId: host.id, amountSantim: 1_425_000, feeSantim: 75_000, status: "due", dueAt: now });
    expect(await hostEvent({ host, input: { ...paid, capacity: 100, priceSantim: 10000 }, now })).toMatchObject({ ok: true });
    expect(await hostEvent({ host, input: { ...paid, capacity: 1, priceSantim: 100 }, now })).toMatchObject({ ok: false });

    await db.insert(hostLimits).values({ userId: host.id, capsLiftedAt: now, capsLiftedBy: "admin" });
    expect(await hostEvent({ host, input: { ...paid, capacity: 500, priceSantim: 100000 }, now })).toMatchObject({ ok: true });
  });

  it("frees the cap once an event that sold nothing is over, but not one Meda still holds money for", async () => {
    await hostWithTerms("seller-3", "Tirunesh Dibaba");
    await db.insert(hostPayoutAccounts).values({ userId: "seller-3", ...payoutAccount("Tirunesh Dibaba") });
    const host = { id: "seller-3", name: "Tirunesh Dibaba" };
    const past = { ...paid, capacity: 50, startsAt: new Date("2026-12-10T08:00:00Z") };
    const [unsold] = await db.insert(events).values({ ...past, organizerId: host.id }).returning({ id: events.id });
    expect(await hostEvent({ host, input: paid, now })).toMatchObject({ ok: true });
    await db.delete(events).where(eq(events.organizerId, host.id));

    const [held] = await db.insert(events).values({ ...past, organizerId: host.id }).returning({ id: events.id });
    await db.insert(payments).values({ txRef: `meda-held-${held.id}`, eventId: held.id, amountSantim: 50000, spots: 1, status: "paid", medaFeeSantim: 2500 });
    expect(await hostEvent({ host, input: paid, now })).toMatchObject({ ok: false, reason: "cannot-sell" });
    expect(unsold.id).not.toBe(held.id);
  });
});

describe("hostEvent red-flag review (issue #86)", () => {
  const now = new Date("2026-12-18T09:00:00Z");

  it("holds a brand-new host's high-priced event out of search, tells the host once and emails the owner", async () => {
    notifyOwner.mockClear();
    await hostWithTerms("flag-1", "Kenenisa Bekele", now);
    await db.insert(hostPayoutAccounts).values({ userId: "flag-1", ...payoutAccount("Kenenisa Bekele") });
    const host = { id: "flag-1", name: "Kenenisa Bekele" };
    const result = await hostEvent({ host, input: { ...input, title: "Gala night", priceSantim: 150_000, capacity: 10 }, now });
    expect(result).toMatchObject({ ok: true, inReview: ["new-account-high-price"] });
    if (!result.ok) throw new Error("expected the event to be stored");

    const [row] = await db.select().from(events).where(eq(events.id, result.eventId));
    expect(row).toMatchObject({ reviewHeldAt: now, reviewFlags: ["new-account-high-price"] });
    expect(await db.select({ kind: notifications.kind }).from(notifications).where(eq(notifications.userId, "flag-1"))).toEqual([{ kind: "event_in_review" }]);
    expect(notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ subject: "Event held for review: Gala night" }), expect.anything());
    const found = await searchEvents(db, { query: "Gala", page: 1, now });
    expect(found.items).toEqual([]);

    // A cheaper event from the same host goes straight on sale.
    expect(await hostEvent({ host, input: { ...input, title: "Cheap run", priceSantim: 5000, capacity: 5 }, now })).toMatchObject({ ok: true, inReview: [] });
  });

  it("lets a host verified for split payouts skip the listing checks", async () => {
    await hostWithTerms("flag-2", "Haile Gebrselassie");
    await db.insert(hostPayoutAccounts).values({ userId: "flag-2", ...payoutAccount("Haile Gebrselassie"), splitApprovedAt: now, splitApprovedBy: "admin" });
    expect(await hostEvent({ host: { id: "flag-2", name: "Haile Gebrselassie" }, input: { ...input, priceSantim: 150_000 }, now })).toMatchObject({ ok: true, inReview: [] });
  });
});

describe("host terms (issue #87)", () => {
  it("records the first acceptance of the current version, even as the host's first act on Meda", async () => {
    const first = new Date("2026-12-19T08:00:00Z");
    expect(await loadHostTermsAcceptedAt("terms-1")).toBeNull();
    await acceptHostTerms({ userId: "terms-1", name: "Genzebe Dibaba", now: first });
    await acceptHostTerms({ userId: "terms-1", name: "Genzebe Dibaba", now: new Date("2026-12-20T08:00:00Z") });
    expect(await loadHostTermsAcceptedAt("terms-1")).toEqual(first);
    // An older version no longer counts.
    await db.update(userProfiles).set({ hostTermsVersion: "2020-01-01" }).where(eq(userProfiles.userId, "terms-1"));
    expect(await loadHostTermsAcceptedAt("terms-1")).toBeNull();
  });
});
