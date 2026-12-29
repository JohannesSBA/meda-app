// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, eventNotes, events, eventSeries, organizationSpaces, organizations, payments, type NewEventRow } from "@/lib/db/schema";
import { addPeople, person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";
import { parseEventsFilter } from "@/lib/organizations/event-filter";
import { findWorkspaceEvent, listAllWorkspaceEvents, listCalendarDays, listFilterChoices, listWorkspaceBookings, listWorkspaceEvents } from "@/lib/organizations/workspace-queries";

const NOW = new Date("2026-12-22T12:00:00Z");
const DEAL = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
const game = { kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, durationMinutes: 60, priceSantim: 0, capacity: 10, organizerId: "owner" } as const;

let db: Database;
let close: () => Promise<void>;
let organizationId = "";
const ids: Record<string, string> = {};

const at = (time: string) => new Date(`2026-12-${time}:00Z`);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, person("tirunesh", "Tirunesh"), "haile", "abebe", "stranger");
  const [bole, other] = await db.insert(organizations).values([{ ...DEAL, name: "Bole pitch" }, { ...DEAL, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  const mine = (title: string, startsAt: Date, extra: Partial<NewEventRow> = {}): NewEventRow => ({ ...game, title, startsAt, organizationId, ...extra });
  const rows = await db
    .insert(events)
    .values([
      mine("Old", at("10T09:00")),
      mine("Recent", at("21T09:00")),
      mine("Running", at("22T11:30")),
      mine("A", at("24T06:00")),
      mine("B", at("24T07:00")),
      mine("C", at("24T08:00")),
      mine("D", at("24T09:00")),
      mine("Called off", at("24T05:00"), { cancelledAt: NOW }),
      // 22:00 UTC on the 24th is already the 25th in Addis Ababa.
      mine("Late night", at("24T22:00")),
      mine("Someone else's", at("24T06:00"), { organizationId: other.id }),
      mine("A regular host's", at("24T06:00"), { organizationId: null }),
    ])
    .returning({ id: events.id, title: events.title });
  for (const row of rows) ids[row.title] = row.id;

  const [paid] = await db
    .insert(bookings)
    .values([
      { eventId: ids.A, userId: "tirunesh", spots: 2, status: "confirmed", createdAt: at("20T09:00") },
      { eventId: ids.A, userId: "haile", spots: 1, status: "pending", holdExpiresAt: new Date(NOW.getTime() - 1), createdAt: at("21T09:00") },
      { eventId: ids.B, userId: "haile", spots: 1, status: "cancelled" },
      { eventId: ids.Recent, userId: "tirunesh", spots: 1, status: "confirmed", checkedInAt: at("21T09:00") },
      { eventId: ids.Recent, userId: "abebe", spots: 1, status: "confirmed" },
      { eventId: ids["Someone else's"], userId: "stranger", spots: 1, status: "confirmed" },
    ])
    .returning({ id: bookings.id });
  await db.insert(payments).values({ txRef: "tx", bookingId: paid.id, eventId: ids.A, userId: "tirunesh", amountSantim: 100, spots: 2, status: "paid" });
});
afterAll(() => close());

describe("what a partner's workspace lists", () => {
  it("lists only its own events, upcoming soonest first and past latest first", async () => {
    const titles = async (view: "upcoming" | "past") => (await listWorkspaceEvents(db, { organizationId, filter: parseEventsFilter({ view }), page: 1, now: NOW })).items.map((event) => event.title);
    expect(await titles("upcoming")).toEqual(["Running", "Called off", "A", "B", "C", "D", "Late night"]);
    expect(await titles("past")).toEqual(["Recent", "Old"]);
    const day = await listWorkspaceEvents(db, { organizationId, filter: parseEventsFilter({ from: "2026-12-24", to: "2026-12-24" }), page: 1, now: NOW });
    expect(day.items.map((event) => event.title)).toEqual(["Called off", "A", "B", "C", "D"]);
    expect(day.items[1].spotsTaken).toBe(2);
  });

  it("finds events by words, dates, type, recurring event and status, never another partner's (MED-57)", async () => {
    const titles = async (params: Record<string, string>) => (await listAllWorkspaceEvents(db, { organizationId, filter: parseEventsFilter(params), now: NOW })).map((event) => event.title);
    expect(await titles({ q: "late BOLE" })).toEqual(["Late night"]);
    expect(await titles({ q: "100%" })).toEqual([]);
    // Dates reach both ways from today, both days included.
    expect(await titles({ view: "past", from: "2026-12-21", to: "2026-12-22" })).toEqual(["Recent", "Running"]);
    expect(await titles({ from: "2026-12-25" })).toEqual(["Late night"]);
    expect(await titles({ to: "2026-12-10" })).toEqual(["Old"]);
    expect(await titles({ kind: "Training" })).toEqual([]);
    expect(await titles({ status: "cancelled" })).toEqual(["Called off"]);
    expect(await titles({ status: "on" })).toEqual(["Running", "A", "B", "C", "D", "Late night"]);

    const [series] = await db
      .insert(eventSeries)
      .values({ organizationId, repeats: "weekly", intervalWeeks: 1, weekdays: [4], startsOn: "2026-12-24", startTime: "12:00", title: "D", kind: "Training", venue: game.venue, area: game.area, latitude: 9, longitude: 38, durationMinutes: 60, priceSantim: 0, capacity: 10, visibility: "private", payment: "online" })
      .returning();
    await db.update(events).set({ seriesId: series.id, seriesDate: "2026-12-24", kind: "Training", salesPausedAt: NOW }).where(eq(events.id, ids.D));
    expect(await titles({ series: series.id })).toEqual(["D"]);
    expect(await titles({ kind: "Training" })).toEqual(["D"]);
    expect(await titles({ status: "stopped" })).toEqual(["D"]);
    expect(await listFilterChoices(db, organizationId)).toEqual({ kinds: ["5-a-side", "Training"], series: [series], spaces: [] });
  });

  it("narrows the list and the calendar to one pitch, and names it (MED-58)", async () => {
    const [far] = await db.insert(organizationSpaces).values({ organizationId, name: "Far pitch", retiredAt: NOW }).returning();
    await db.update(events).set({ spaceId: far.id }).where(eq(events.id, ids.B));
    const listed = await listAllWorkspaceEvents(db, { organizationId, filter: parseEventsFilter({ pitch: far.id }), now: NOW });
    expect(listed.map(({ title, spaceName }) => [title, spaceName])).toEqual([["B", "Far pitch"]]);
    const days = await listCalendarDays(db, { organizationId, spaceId: far.id, from: at("20T21:00"), to: at("27T21:00"), perDay: 3, now: NOW });
    expect([...days.values()].map(({ events: shown, total }) => [shown.map((event) => event.spaceName), total])).toEqual([[["Far pitch"], 1]]);
    expect((await listFilterChoices(db, organizationId)).spaces).toEqual([far]);
  });

  it("totals who booked, who came and what was paid, also by guests who deleted their account (MED-57)", async () => {
    await db.insert(directPayments).values([
      { eventId: ids.Recent, amountSantim: 700, method: "cash" },
      { eventId: ids.Recent, amountSantim: 900, method: "cash", undoneAt: NOW },
    ]);
    await db.insert(payments).values([
      { txRef: "gone", eventId: ids.Recent, amountSantim: 50, spots: 1, status: "paid" },
      { txRef: "back", eventId: ids.Recent, amountSantim: 60, spots: 1, status: "refunded" },
    ]);
    await db.insert(eventNotes).values({ eventId: ids.Recent, body: "Lights failed" });
    const listed = await listWorkspaceEvents(db, { organizationId, filter: parseEventsFilter({ view: "past" }), page: 1, now: NOW });
    expect(listed.items.map(({ title, spotsTaken, arrived, collectedSantim, note }) => [title, spotsTaken, arrived, collectedSantim, note])).toEqual([
      ["Recent", 2, 1, 750, "Lights failed"],
      ["Old", 0, 0, 0, null],
    ]);
  });

  it("finds an event to copy only when it is the partner's", async () => {
    expect(await findWorkspaceEvent(db, { organizationId, eventId: ids.A })).toMatchObject({ title: "A" });
    expect(await findWorkspaceEvent(db, { organizationId, eventId: ids["Someone else's"] })).toBeNull();
  });

  it("gives each calendar day its first three events and how many it has, without cancelled ones", async () => {
    const days = await listCalendarDays(db, { organizationId, spaceId: null, from: at("20T21:00"), to: at("27T21:00"), perDay: 3, now: NOW });
    expect([...days].map(([day, { events: shown, total }]) => [day, shown.map((event) => event.title), total])).toEqual([
      ["2026-12-21", ["Recent"], 1],
      ["2026-12-22", ["Running"], 1],
      ["2026-12-24", ["A", "B", "C"], 4],
      ["2026-12-25", ["Late night"], 1],
    ]);
    expect(days.get("2026-12-24")?.events[0].spotsTaken).toBe(2);

    const roomier = await listCalendarDays(db, { organizationId, spaceId: null, from: at("20T21:00"), to: at("27T21:00"), perDay: 40, now: NOW });
    expect(roomier.get("2026-12-24")?.events.map((event) => event.title)).toEqual(["A", "B", "C", "D"]);
  });

  it("lists bookings by event with who paid and who came, cancelled ones last", async () => {
    const list = async (view: "upcoming" | "past") => (await listWorkspaceBookings(db, { organizationId, view, page: 1, now: NOW })).items;
    expect((await list("upcoming")).map((row) => [row.event.title, row.guestName, row.status, row.paid])).toEqual([
      ["A", "Tirunesh", "confirmed", true],
      ["A", "haile", "pending", false],
      ["B", "haile", "cancelled", false],
    ]);
    const past = await list("past");
    expect(past.map((row) => row.event.title)).toEqual(["Recent", "Recent"]);
    expect(past.filter((row) => row.checkedInAt)).toHaveLength(1);
  });
});
