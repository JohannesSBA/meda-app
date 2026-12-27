// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, featureFlags, moneyEntries, organizationInvites, organizationMembers, organizations, organizationSetups, organizationSpaces } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

import { findSetup, findSetups, findStarted, leaveStep, putOffSetup, saveOffers, setListHidden } from "@/lib/organizations/setup";
import { isSetupOpen } from "@/lib/organizations/setup-rules";

const NOW = new Date("2026-12-27T12:00:00Z");
const ownerId = "owner";

let db: Database;
let close: () => Promise<void>;
let organizationId = "";

const setFlag = (enabled: boolean) => db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "partner_onboarding"));

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, ownerId, "manager");
});
afterAll(() => close());

beforeEach(async () => {
  await db.delete(events);
  await db.delete(organizations);
  await setFlag(true);
  [{ id: organizationId }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
  await db.insert(organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
});

describe("setting up a partner (MED-76)", () => {
  it("starts with nothing done", async () => {
    expect(await findSetup(db, organizationId)).toEqual({ isStarted: false, offers: null, done: [], skipped: [], closedAt: null, listHiddenAt: null });
  });

  it("reads several partners at once, each with its own data (MED-86)", async () => {
    const [other] = await db.insert(organizations).values({ name: "Gerji pitch", dealAmountSantim: 1, dealPeriod: "month" }).returning();
    await db.insert(organizationSpaces).values({ organizationId: other.id, name: "Pitch A" });
    const setups = await findSetups(db, [organizationId, other.id]);
    expect(setups.get(organizationId)?.done).toEqual([]);
    expect(setups.get(other.id)?.done).toEqual(["pitches"]);
    expect((await findSetups(db, [])).size).toBe(0);
  });

  it("keeps the answer, and goes to the step that fits it", async () => {
    expect(await saveOffers(db, { ownerId, offers: "events", now: NOW })).toEqual({ ok: true, next: "place" });
    expect(await saveOffers(db, { ownerId, offers: "both", now: NOW })).toEqual({ ok: true, next: "pitches" });
    expect(await findSetup(db, organizationId)).toMatchObject({ isStarted: true, offers: "both", done: ["welcome"], closedAt: null });
  });

  it("sees what was done anywhere else in the workspace", async () => {
    await db.update(organizations).set({ area: "Bole", latitude: 8.99, longitude: 38.78 }).where(eq(organizations.id, organizationId));
    const [space] = await db.insert(organizationSpaces).values({ organizationId, name: "Pitch A" }).returning();
    await db.insert(organizationInvites).values({ organizationId, email: "a@b.et", role: "manager", codeHash: "hash", expiresAt: NOW });
    await db.insert(events).values({ title: "League", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: NOW, durationMinutes: 60, priceSantim: 0, capacity: 10, organizerId: ownerId, organizationId });
    expect((await findSetup(db, organizationId)).done).toEqual(["pitches", "place", "team", "first"]);
    // A pitch that is no longer used and an invite that was withdrawn don't count.
    await db.update(organizationSpaces).set({ retiredAt: NOW }).where(eq(organizationSpaces.id, space.id));
    await db.delete(organizationInvites);
    expect((await findSetup(db, organizationId)).done).toEqual(["place", "first"]);
    await db.insert(organizationMembers).values({ userId: "manager", organizationId, role: "manager" });
    expect((await findSetup(db, organizationId)).done).toContain("team");
  });

  it("counts a step left undone as skipped, once, and one that is done as done", async () => {
    await saveOffers(db, { ownerId, offers: "pitches", now: NOW });
    expect(await leaveStep(db, { ownerId, step: "pitches", now: NOW })).toEqual({ ok: true, next: "place" });
    await leaveStep(db, { ownerId, step: "pitches", now: NOW });
    await leaveStep(db, { ownerId, step: "welcome", now: NOW });
    expect(await findSetup(db, organizationId)).toMatchObject({ skipped: ["pitches"], closedAt: null });
  });

  it("is over after the last step, or when the owner puts it off, keeping the answers", async () => {
    await saveOffers(db, { ownerId, offers: "pitches", now: NOW });
    expect(await leaveStep(db, { ownerId, step: "first", now: NOW })).toEqual({ ok: true, next: "done" });
    expect(await findSetup(db, organizationId)).toMatchObject({ offers: "pitches", closedAt: NOW });
    await db.delete(organizationSetups);
    expect(await putOffSetup(db, { ownerId, now: NOW })).toEqual({ ok: true, next: null });
    expect(await findSetup(db, organizationId)).toMatchObject({ isStarted: true, offers: null, closedAt: NOW });
  });

  it("goes back to the calendar from a step they return to after setting up (MED-81)", async () => {
    await saveOffers(db, { ownerId, offers: "pitches", now: NOW });
    await putOffSetup(db, { ownerId, now: NOW });
    expect(await leaveStep(db, { ownerId, step: "place", now: NOW })).toEqual({ ok: true, next: null });
    expect(await saveOffers(db, { ownerId, offers: "events", now: NOW })).toEqual({ ok: true, next: null });
  });

  it("never pulls a partner from before the wizard into it, whatever its owner does on a step (MED-81)", async () => {
    await db.insert(organizationSpaces).values({ organizationId, name: "Pitch A" });
    const isOpen = async () => isSetupOpen(await findSetup(db, organizationId));
    expect(await leaveStep(db, { ownerId, step: "place", now: NOW })).toEqual({ ok: true, next: null });
    expect(await putOffSetup(db, { ownerId, now: NOW })).toEqual({ ok: true, next: null });
    expect(await findSetup(db, organizationId)).toMatchObject({ isStarted: false, skipped: [] });
    expect(await isOpen()).toBe(false);
    expect(await saveOffers(db, { ownerId, offers: "pitches", now: NOW })).toEqual({ ok: true, next: null });
    expect(await isOpen()).toBe(false);
  });

  it("hides the list of what's left and brings it back, without starting the wizard", async () => {
    expect(await setListHidden(db, { ownerId, isHidden: true, now: NOW })).toEqual({ ok: true, next: null });
    expect(await findSetup(db, organizationId)).toMatchObject({ isStarted: false, listHiddenAt: NOW });
    await setListHidden(db, { ownerId, isHidden: false, now: NOW });
    expect(await findSetup(db, organizationId)).toMatchObject({ isStarted: false, listHiddenAt: null });
    expect(await setListHidden(db, { ownerId: "manager", isHidden: true, now: NOW })).toEqual({ ok: false, reason: "not-owner" });
  });

  it("changes nothing for staff or strangers, or while the wizard is off", async () => {
    await db.insert(organizationMembers).values({ userId: "manager", organizationId, role: "manager" });
    expect(await saveOffers(db, { ownerId: "manager", offers: "both", now: NOW })).toEqual({ ok: false, reason: "not-owner" });
    expect(await leaveStep(db, { ownerId: "nobody", step: "team", now: NOW })).toEqual({ ok: false, reason: "not-owner" });
    await setFlag(false);
    expect(await putOffSetup(db, { ownerId, now: NOW })).toEqual({ ok: false, reason: "feature-disabled" });
    expect(await db.$count(organizationSetups)).toBe(0);
  });
});

describe("whether a screen ever had anything on it (MED-83)", () => {
  const event = { kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: NOW, durationMinutes: 60, priceSantim: 0, capacity: 10, organizerId: ownerId };
  const started = async () => {
    const { hasOwnEvent, hasBooking, hasMoney } = await findStarted(db, organizationId);
    return { hasOwnEvent, hasBooking, hasMoney };
  };

  it("counts events, bookings and money of this partner alone", async () => {
    // Someone's own event, outside the partner.
    await db.insert(events).values({ ...event, title: "Sunday run" });
    expect(await started()).toEqual({ hasOwnEvent: false, hasBooking: false, hasMoney: false });
    const [league] = await db.insert(events).values({ ...event, title: "League", organizationId }).returning();
    await db.insert(bookings).values({ eventId: league.id, userId: "manager", spots: 1, status: "cancelled" });
    await db.insert(moneyEntries).values({ organizationId, kind: "expense", category: "water", amountSantim: 100, method: "cash", day: "2026-12-27" });
    expect(await started()).toEqual({ hasOwnEvent: true, hasBooking: true, hasMoney: true });
  });

  it("doesn't count money that was removed again", async () => {
    await db.insert(moneyEntries).values({ organizationId, kind: "expense", category: "water", amountSantim: 100, method: "cash", day: "2026-12-27", removedAt: NOW });
    expect(await started()).toMatchObject({ hasMoney: false });
  });
});
