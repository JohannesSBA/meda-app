// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, organizationContacts, organizations, profilePictures, userProfiles, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { getHostCard, getPartnerHostCard } from "@/lib/hosts/card-queries";

let db: Database;
let close: () => Promise<void>;

const NOW = new Date("2026-12-19T12:00:00Z");
const hoursFromNow = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

const run: NewEventRow = {
  title: "Morning run",
  kind: "Run club",
  venue: "Meskel Square",
  area: "Kirkos",
  latitude: 9.01,
  longitude: 38.76,
  startsAt: hoursFromNow(-48),
  durationMinutes: 60,
  priceSantim: 0,
  capacity: 20,
  organizerId: "host",
};

async function addEvent(values: Partial<NewEventRow>): Promise<string> {
  const [{ id }] = await db.insert(events).values({ ...run, ...values }).returning({ id: events.id });
  return id;
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(async () => {
  await close();
});
beforeEach(async () => {
  await db.delete(events);
  await db.delete(userProfiles);
  await db.delete(profilePictures);
});

describe("getHostCard", () => {
  it("counts the host's finished events and every checked-in spot", async () => {
    await db.insert(userProfiles).values({ userId: "host", name: "Abebe Bikila", createdAt: new Date("2026-03-02T08:00:00Z") });
    const finished = await addEvent({});
    const alsoFinished = await addEvent({ startsAt: hoursFromNow(-200) });
    await addEvent({ startsAt: hoursFromNow(-72), cancelledAt: hoursFromNow(-100) });
    await addEvent({ startsAt: hoursFromNow(24) });
    // Still running: it hasn't finished, so it isn't counted yet.
    await addEvent({ startsAt: hoursFromNow(-0.5) });
    // Someone else's event.
    const other = await addEvent({ organizerId: "someone-else" });
    await db.insert(bookings).values([
      { eventId: finished, userId: "a", spots: 3, status: "confirmed", checkedInAt: hoursFromNow(-47) },
      { eventId: finished, userId: "b", spots: 2, status: "confirmed" },
      { eventId: alsoFinished, userId: "c", spots: 1, status: "confirmed", checkedInAt: hoursFromNow(-199) },
      { eventId: other, userId: "d", spots: 4, status: "confirmed", checkedInAt: hoursFromNow(-47) },
    ]);

    expect(await getHostCard(db, "host", NOW)).toEqual({
      name: "Abebe Bikila",
      image: null,
      onMedaSince: new Date("2026-03-02T08:00:00Z"),
      eventsHosted: 2,
      guestsCheckedIn: 4,
      hasPublicProfile: true,
    });
  });

  it("links the host's uploaded picture, versioned by when it changed", async () => {
    await db.insert(userProfiles).values({ userId: "host", name: "Abebe Bikila" });
    const uploaded = new Date("2026-12-01T00:00:00Z");
    await db.insert(profilePictures).values({ userId: "host", contentType: "image/png", data: new Uint8Array([1, 2, 3]), updatedAt: uploaded });

    expect(await getHostCard(db, "host", NOW)).toMatchObject({ image: `/api/profile-pictures/host?v=${uploaded.getTime()}`, eventsHosted: 0, guestsCheckedIn: 0 });
  });

  it("gives a public profile only to hosts of an event anyone can find", async () => {
    await db.insert(userProfiles).values({ userId: "host", name: "Abebe Bikila" });
    expect(await getHostCard(db, "host", NOW)).toMatchObject({ hasPublicProfile: false });
    await addEvent({ membersOnly: true });
    await addEvent({ cancelledAt: NOW });
    expect(await getHostCard(db, "host", NOW)).toMatchObject({ hasPublicProfile: false });
    await addEvent({ startsAt: hoursFromNow(24) });
    expect(await getHostCard(db, "host", NOW)).toMatchObject({ hasPublicProfile: true });
  });

  it("counts a partner's events for the partner, not for its owner", async () => {
    await db.insert(userProfiles).values({ userId: "host", name: "Abebe Bikila" });
    const [partner] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 100_000, dealPeriod: "month" }).returning();
    await addEvent({ organizationId: partner.id });
    expect(await getHostCard(db, "host", NOW)).toMatchObject({ eventsHosted: 0, hasPublicProfile: false });
    expect(await getPartnerHostCard(db, partner.id, NOW)).toMatchObject({ name: "Bole pitch", eventsHosted: 1, hasPublicProfile: false });
  });

  it("is null when Meda doesn't know the host", async () => {
    expect(await getHostCard(db, "nobody", NOW)).toBeNull();
    expect(await getHostCard(db, "", NOW)).toBeNull();
  });

  it("leaves guests a partner added by hand out of its public record (MED-34)", async () => {
    const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
    const [contact] = await db.insert(organizationContacts).values({ organizationId, name: "Kebede" }).returning({ id: organizationContacts.id });
    const eventId = await addEvent({ organizationId });
    const arrived = { eventId, status: "confirmed", checkedInAt: hoursFromNow(-47) } as const;
    await db.insert(bookings).values([{ ...arrived, userId: "a", spots: 2 }, { ...arrived, contactId: contact.id, spots: 9 }]);
    await db.insert(userProfiles).values({ userId: "host", name: "Abebe Bikila" });
    expect(await getPartnerHostCard(db, organizationId, NOW)).toMatchObject({ eventsHosted: 1, guestsCheckedIn: 2 });
    // A partner's event is on the partner's record, not on the record of whoever it is under (MED-38).
    expect(await getHostCard(db, "host", NOW)).toMatchObject({ eventsHosted: 0, guestsCheckedIn: 0 });
  });
});
