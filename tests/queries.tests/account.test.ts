// @vitest-environment node
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import { hostNotBannedSql } from "@/lib/admin/ban-sql";
import { CODE_PURPOSES, codeIdentifier } from "@/lib/auth/codes";
import type { Database } from "@/lib/db/client";
import { accountBans, bookings, directPayments, eventReports, events, groupMembers, groups, hostLimits, hostMessages, hostPayoutAccounts, hostPayouts, notifications, organizationMembers, organizations, payments, profilePictures, sessions, userProfiles, users, verifications } from "@/lib/db/schema";
import { addPeople } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";
import { getEventDetails } from "@/lib/events/queries";
import { createGroup } from "@/lib/groups/queries";

const ME = "user-me";
const SOMEONE = "user-someone";
const NOW = new Date("2026-12-19T12:00:00Z");

let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "partner-owner", "user-checked-in-88", "user-guest-88", "user-leader", "user-me", "partner-staff", "user-other-88", "user-second", "user-someone", "user-first", "user-third", "user-co-lead");
});

afterAll(async () => {
  await close();
});

describe("deleteAccountData", () => {
  it("keeps a banned host's events hidden and closed, but not anyone else's (issue #117)", async () => {
    await addPeople(db, "banned-host", "good-host");
    await db.insert(accountBans).values({ userId: "banned-host", reason: "Fake events", bannedBy: "user-leader", bannedAt: NOW });
    const row = { title: "City night race", kind: "Race", venue: "Meskel Square", area: "Kirkos", latitude: 9.01, longitude: 38.76, startsAt: new Date("2027-01-10T17:00:00Z"), durationMinutes: 90, priceSantim: 0, capacity: 20 };
    const hosted = await db.insert(events).values([{ ...row, organizerId: "banned-host" }, { ...row, organizerId: "good-host" }]).returning({ id: events.id });
    const ids = hosted.map(({ id }) => id);
    const visible = async () => (await db.select({ id: events.id }).from(events).where(and(inArray(events.id, ids), hostNotBannedSql()))).map(({ id }) => id);
    expect(await visible()).toEqual([ids[1]]);

    await deleteAccountData(db, { userId: "banned-host", now: NOW });
    await deleteAccountData(db, { userId: "good-host", now: NOW });
    expect(await db.select().from(accountBans)).toEqual([]);
    expect(await visible()).toEqual([ids[1]]);
    expect(await getEventDetails(db, ids[0], NOW)).toMatchObject({ hostBanned: true });
    expect(await getEventDetails(db, ids[1], NOW)).toMatchObject({ hostBanned: false });
    await db.delete(events).where(inArray(events.id, ids));
  });

  it("keeps what a partner was paid, without the guest's booking or who recorded it (MED-35)", async () => {
    await addPeople(db, "partner-owner-35", "guest-35", "staff-35");
    const [partner] = await db.insert(organizations).values({ name: "Direct pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
    const place = { venue: "Pitch", area: "Bole", latitude: 8.99, longitude: 38.78, durationMinutes: 90, capacity: 10 };
    const [event] = await db
      .insert(events)
      .values({ ...place, title: "Paid at the pitch", kind: "5-a-side", startsAt: new Date("2026-12-18T13:00:00Z"), priceSantim: 15000, payment: "direct", organizationId: partner.id, organizerId: "partner-owner-35" })
      .returning({ id: events.id });
    const [booking] = await db.insert(bookings).values({ eventId: event.id, userId: "guest-35", spots: 1, status: "confirmed" }).returning({ id: bookings.id });
    const paid = { eventId: event.id, bookingId: booking.id, amountSantim: 15000, method: "cash" } as const;
    await db.insert(directPayments).values([{ ...paid, recordedBy: "staff-35", undoneAt: NOW, undoneBy: "staff-35" }, { ...paid, recordedBy: "staff-35" }]);
    await deleteAccountData(db, { userId: "guest-35", now: NOW });
    await deleteAccountData(db, { userId: "staff-35", now: NOW });
    const kept = expect.objectContaining({ bookingId: null, recordedBy: null, undoneBy: null, amountSantim: 15000 });
    expect(await db.select().from(directPayments)).toEqual([kept, kept]);
    await db.delete(directPayments);
    await db.delete(events).where(eq(events.id, event.id));
    await db.delete(organizations).where(eq(organizations.id, partner.id));
  });

  it("removes how the person signs in, every session and unused codes, and nobody else's", async () => {
    for (const id of ["leaving", "staying"]) {
      await addPeople(db, { id, name: id, email: `${id}@example.com` });
      await db.insert(sessions).values({ id, token: id, userId: id, expiresAt: NOW });
      for (const purpose of CODE_PURPOSES) await db.insert(verifications).values({ id: `${purpose}-${id}`, identifier: codeIdentifier(purpose, `${id}@example.com`), value: "x", expiresAt: NOW });
    }
    await deleteAccountData(db, { userId: "leaving", now: NOW });
    expect(await db.select({ id: users.id }).from(users).where(inArray(users.id, ["leaving", "staying"]))).toEqual([{ id: "staying" }]);
    expect(await db.select({ id: sessions.id }).from(sessions)).toEqual([{ id: "staying" }]);
    // A code asked for but never used names their email.
    expect((await db.select({ id: verifications.id }).from(verifications)).map((row) => row.id).sort()).toEqual(["email-verification-staying", "forget-password-staying"]);
  });

  it("takes a partner's owner out of it and keeps the partner and its staff (MED-17)", async () => {
    const owner = "partner-owner";
    const [partner] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
    await db.insert(organizationMembers).values([
      { userId: owner, organizationId: partner.id, role: "owner" },
      { userId: "partner-staff", organizationId: partner.id, role: "manager" },
    ]);
    await deleteAccountData(db, { userId: owner, now: NOW });
    expect(await db.select({ userId: organizationMembers.userId }).from(organizationMembers)).toEqual([{ userId: "partner-staff" }]);
    expect(await db.select({ name: organizations.name }).from(organizations)).toEqual([{ name: "Bole pitch" }]);
  });

  it("removes the person's bookings, memberships, notifications, picture and groups left empty, anonymises their payments, and nothing of anyone else's", async () => {
    const [event] = await db
      .insert(events)
      .values({
        title: "Saturday 5-a-side",
        kind: "Pickup game",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsAt: new Date("2026-12-19T13:00:00Z"),
        durationMinutes: 90,
        priceSantim: 15000,
        capacity: 10,
        organizerId: ME,
      })
      .returning({ id: events.id });
    const [myBooking] = await db
      .insert(bookings)
      .values([
        { eventId: event.id, userId: ME, spots: 1 },
        { eventId: event.id, userId: SOMEONE, spots: 2 },
      ])
      .returning({ id: bookings.id });
    await db.insert(payments).values([
      { txRef: "meda-mine", bookingId: myBooking.id, eventId: event.id, userId: ME, payerEmail: "me@example.com", amountSantim: 15000, spots: 1, status: "paid" },
      { txRef: "meda-theirs", eventId: event.id, userId: SOMEONE, payerEmail: "s@example.com", amountSantim: 30000, spots: 2 },
    ]);
    const mine = await createGroup(db, { userId: ME, input: { name: "Just me", kind: "team", area: "" } });
    const shared = await createGroup(db, { userId: ME, input: { name: "Bole Lions", kind: "club", area: "Bole" } });
    await db.insert(groupMembers).values({ groupId: shared, userId: SOMEONE });
    await db.insert(notifications).values([
      { userId: ME, kind: "booking_confirmed", eventId: event.id },
      { userId: SOMEONE, kind: "payment_received", eventId: event.id },
    ]);
    const picture = { contentType: "image/png" as const, data: Uint8Array.from([1, 2, 3]) };
    await db.insert(profilePictures).values([{ userId: ME, ...picture }, { userId: SOMEONE, ...picture }]);
    await db.insert(userProfiles).values([{ userId: ME, hostTermsVersion: "1" }, { userId: SOMEONE, hostTermsVersion: "1" }]);
    const payout = { chapaSubaccountId: "sub", bankCode: "128", bankName: "CBE", accountName: "X", accountLast4: "1234" };
    await db.insert(hostPayoutAccounts).values([{ userId: ME, ...payout }, { userId: SOMEONE, ...payout }]);
    await db.insert(hostLimits).values([{ userId: ME, capsLiftedAt: new Date(), capsLiftedBy: "admin" }, { userId: SOMEONE }]);
    await db.insert(hostMessages).values([{ eventId: event.id, hostId: ME, body: "Mine" }, { eventId: event.id, hostId: SOMEONE, body: "Theirs" }]);
    const theirs = await createGroup(db, { userId: SOMEONE, input: { name: "Theirs", kind: "pickup", area: "" } });
    await db.insert(hostPayouts).values({ eventId: event.id, hostId: ME, amountSantim: 14250, feeSantim: 750, status: "review", reviewReason: "few-check-ins", dueAt: new Date(), reviewedBy: ME });
    await db.insert(eventReports).values([
      { eventId: event.id, reporterId: ME, reason: "fake", reporterBooked: true, dismissedAt: new Date(), dismissedBy: ME },
      { eventId: event.id, reporterId: SOMEONE, reason: "unsafe", reporterBooked: false },
    ]);

    await deleteAccountData(db, { userId: ME, now: NOW });

    // Reports stay for admins, without who sent or dismissed them (issue #85).
    expect(await db.select({ reporterId: eventReports.reporterId, dismissedBy: eventReports.dismissedBy, reason: eventReports.reason }).from(eventReports).orderBy(eventReports.reason)).toEqual([
      { reporterId: null, dismissedBy: null, reason: "fake" },
      { reporterId: SOMEONE, dismissedBy: null, reason: "unsafe" },
    ]);

    expect(await db.select({ userId: bookings.userId }).from(bookings)).toEqual([{ userId: SOMEONE }]);
    expect((await db.select({ id: groups.id }).from(groups)).map((row) => row.id).sort()).toEqual([shared, theirs].sort());
    expect(await db.select({ userId: groupMembers.userId }).from(groupMembers)).toEqual([
      { userId: SOMEONE },
      { userId: SOMEONE },
    ]);
    expect(mine).toBeTruthy();
    expect(await db.select({ userId: notifications.userId }).from(notifications)).toEqual([{ userId: SOMEONE }]);
    expect(await db.select({ userId: profilePictures.userId }).from(profilePictures)).toEqual([{ userId: SOMEONE }]);
    expect(await db.select({ userId: userProfiles.userId }).from(userProfiles)).toEqual([{ userId: SOMEONE }]);
    expect(await db.select({ userId: hostPayoutAccounts.userId }).from(hostPayoutAccounts)).toEqual([{ userId: SOMEONE }]);
    expect(await db.select({ userId: hostLimits.userId }).from(hostLimits)).toEqual([{ userId: SOMEONE }]);
    expect(await db.select({ hostId: hostMessages.hostId }).from(hostMessages)).toEqual([{ hostId: SOMEONE }]);
    // Payments stay as money records, without who paid or the deleted booking.
    expect(
      await db.select({ txRef: payments.txRef, userId: payments.userId, payerEmail: payments.payerEmail, bookingId: payments.bookingId }).from(payments).orderBy(payments.txRef),
    ).toEqual([
      { txRef: "meda-mine", userId: null, payerEmail: null, bookingId: null },
      { txRef: "meda-theirs", userId: SOMEONE, payerEmail: "s@example.com", bookingId: null },
    ]);
    // Payouts stay as money records, without the host or the reviewing admin (issue #82).
    expect(await db.select({ hostId: hostPayouts.hostId, reviewedBy: hostPayouts.reviewedBy, amountSantim: hostPayouts.amountSantim }).from(hostPayouts)).toEqual([
      { hostId: null, reviewedBy: null, amountSantim: 14250 },
    ]);
    // Their hosted event stays, with the other person's booking.
    expect(await db.select({ id: events.id }).from(events)).toHaveLength(1);
  });

  it("hands a group the person ran alone to its longest-standing member, and leaves groups with another organizer as they are", async () => {
    const leader = "user-leader";
    const [first, second, third, coLead] = ["user-first", "user-second", "user-third", "user-co-lead"];
    const solo = await createGroup(db, { userId: leader, input: { name: "Run club", kind: "club", area: "Kazanchis" } });
    await db.insert(groupMembers).values([
      { groupId: solo, userId: second, joinedAt: new Date("2026-12-02T09:00:00Z") },
      { groupId: solo, userId: first, joinedAt: new Date("2026-12-01T09:00:00Z") },
      { groupId: solo, userId: third, joinedAt: new Date("2026-12-03T09:00:00Z") },
    ]);
    const coRun = await createGroup(db, { userId: leader, input: { name: "Yoga circle", kind: "club", area: "" } });
    await db.insert(groupMembers).values([
      { groupId: coRun, userId: coLead, role: "organizer", joinedAt: new Date("2026-12-05T09:00:00Z") },
      { groupId: coRun, userId: first, joinedAt: new Date("2026-12-01T09:00:00Z") },
    ]);

    await deleteAccountData(db, { userId: leader, now: NOW });

    const rolesIn = async (groupId: string) =>
      Object.fromEntries(
        (await db.select({ userId: groupMembers.userId, role: groupMembers.role }).from(groupMembers).where(eq(groupMembers.groupId, groupId))).map(
          (row) => [row.userId, row.role],
        ),
      );
    expect(await rolesIn(solo)).toEqual({ [first]: "organizer", [second]: "member", [third]: "member" });
    expect(await rolesIn(coRun)).toEqual({ [coLead]: "organizer", [first]: "member" });
  });

  it("cancels upcoming live bookings first, so paid ones are owed back, and leaves started, checked-in and other people's alone (issue #88)", async () => {
    const guest = "user-guest-88";
    const other = "user-other-88";
    const event = (title: string, startsAt: Date) => ({
      title,
      kind: "Concert",
      venue: "Hall",
      area: "Bole",
      latitude: 8.99,
      longitude: 38.78,
      startsAt,
      durationMinutes: 90,
      priceSantim: 50000,
      capacity: 100,
      organizerId: "user-host-88",
    });
    const [upcoming, started, freeUpcoming] = await db
      .insert(events)
      .values([
        event("Upcoming concert", new Date("2026-12-25T18:00:00Z")),
        event("Started concert", new Date("2026-12-19T11:00:00Z")),
        { ...event("Free run", new Date("2026-12-26T06:00:00Z")), priceSantim: 0 },
      ])
      .returning({ id: events.id });
    const [paidUpcoming, paidStarted, , othersBooking] = await db
      .insert(bookings)
      .values([
        { eventId: upcoming.id, userId: guest, spots: 2 },
        { eventId: started.id, userId: guest, spots: 1 },
        { eventId: freeUpcoming.id, userId: guest, spots: 1 },
        { eventId: upcoming.id, userId: other, spots: 1 },
      ])
      .returning({ id: bookings.id });
    await db.insert(payments).values([
      { txRef: "meda-88-upcoming", bookingId: paidUpcoming.id, eventId: upcoming.id, userId: guest, amountSantim: 100000, spots: 2, status: "paid" },
      { txRef: "meda-88-started", bookingId: paidStarted.id, eventId: started.id, userId: guest, amountSantim: 50000, spots: 1, status: "paid" },
      { txRef: "meda-88-other", bookingId: othersBooking.id, eventId: upcoming.id, userId: other, amountSantim: 50000, spots: 1, status: "paid" },
    ]);

    expect(await deleteAccountData(db, { userId: guest, now: NOW })).toEqual({ refundDue: ["meda-88-upcoming"] });

    const statuses = await db
      .select({ txRef: payments.txRef, status: payments.status, userId: payments.userId })
      .from(payments)
      .where(inArray(payments.txRef, ["meda-88-upcoming", "meda-88-started", "meda-88-other"]))
      .orderBy(payments.txRef);
    expect(statuses).toEqual([
      { txRef: "meda-88-other", status: "paid", userId: other },
      { txRef: "meda-88-started", status: "paid", userId: null },
      { txRef: "meda-88-upcoming", status: "refund_due", userId: null },
    ]);
    expect(await db.select({ userId: bookings.userId }).from(bookings).where(eq(bookings.eventId, upcoming.id))).toEqual([{ userId: other }]);
  });

  it("leaves a checked-in booking paid: they came", async () => {
    const guest = "user-checked-in-88";
    const [{ id: eventId }] = await db
      .insert(events)
      .values({ title: "Gala", kind: "Gala", venue: "Hall", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2026-12-19T12:30:00Z"), durationMinutes: 120, priceSantim: 50000, capacity: 50, organizerId: "user-host-88" })
      .returning({ id: events.id });
    const [{ id: bookingId }] = await db.insert(bookings).values({ eventId, userId: guest, spots: 1, checkedInAt: NOW }).returning({ id: bookings.id });
    await db.insert(payments).values({ txRef: "meda-88-checked-in", bookingId, eventId, userId: guest, amountSantim: 50000, spots: 1, status: "paid" });

    expect(await deleteAccountData(db, { userId: guest, now: NOW })).toEqual({ refundDue: [] });
    expect(await db.select({ status: payments.status }).from(payments).where(eq(payments.txRef, "meda-88-checked-in"))).toEqual([{ status: "paid" }]);
  });

  it("needs a person", async () => {
    await expect(deleteAccountData(db, { userId: "", now: NOW })).rejects.toThrow("needs the person's id");
  });
});
