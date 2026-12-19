// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import type { Database } from "@/lib/db/client";
import { bookings, eventReports, events, groupMembers, groups, hostLimits, hostMessages, hostPayoutAccounts, hostPayouts, notifications, payments, profilePictures, userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { createGroup } from "@/lib/groups/queries";

const ME = "user-me";
const SOMEONE = "user-someone";

let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

describe("deleteAccountData", () => {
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
    await db.insert(userProfiles).values([{ userId: ME, name: "Me" }, { userId: SOMEONE, name: "Someone" }]);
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

    await deleteAccountData(db, ME);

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

    await deleteAccountData(db, leader);

    const rolesIn = async (groupId: string) =>
      Object.fromEntries(
        (await db.select({ userId: groupMembers.userId, role: groupMembers.role }).from(groupMembers).where(eq(groupMembers.groupId, groupId))).map(
          (row) => [row.userId, row.role],
        ),
      );
    expect(await rolesIn(solo)).toEqual({ [first]: "organizer", [second]: "member", [third]: "member" });
    expect(await rolesIn(coRun)).toEqual({ [coLead]: "organizer", [first]: "member" });
  });

  it("needs a person", async () => {
    await expect(deleteAccountData(db, "")).rejects.toThrow("needs the person's id");
  });
});
