// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, organizations, payments, type NewEventRow } from "@/lib/db/schema";
import { addPeople, person } from "@/lib/db/test-people";
import { createTestDb } from "@/lib/db/test-db";
import { listCalendarDays, listWorkspaceBookings, listWorkspaceEvents, listWorkspaceGuests } from "@/lib/organizations/workspace-queries";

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
    const titles = async (view: "upcoming" | "past") => (await listWorkspaceEvents(db, { organizationId, when: { view }, page: 1, now: NOW })).items.map((event) => event.title);
    expect(await titles("upcoming")).toEqual(["Running", "Called off", "A", "B", "C", "D", "Late night"]);
    expect(await titles("past")).toEqual(["Recent", "Old"]);
    const day = await listWorkspaceEvents(db, { organizationId, when: { from: at("23T21:00"), to: at("24T21:00") }, page: 1, now: NOW });
    expect(day.items.map((event) => event.title)).toEqual(["Called off", "A", "B", "C", "D"]);
    expect(day.items[1].spotsTaken).toBe(2);
  });

  it("gives each calendar day its first three events and how many it has, without cancelled ones", async () => {
    const days = await listCalendarDays(db, { organizationId, from: at("20T21:00"), to: at("27T21:00"), now: NOW });
    expect([...days].map(([day, { events: shown, total }]) => [day, shown.map((event) => event.title), total])).toEqual([
      ["2026-12-21", ["Recent"], 1],
      ["2026-12-22", ["Running"], 1],
      ["2026-12-24", ["A", "B", "C"], 4],
      ["2026-12-25", ["Late night"], 1],
    ]);
    expect(days.get("2026-12-24")?.events[0].spotsTaken).toBe(2);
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

  it("counts each guest once, by name, leaving out lapsed and cancelled bookings and other partners' guests", async () => {
    const guests = await listWorkspaceGuests(db, { organizationId, page: 1, now: NOW });
    expect(guests.items).toEqual([
      { userId: "abebe", name: "abebe", events: 1, spots: 1, arrived: 0, lastEventAt: at("21T09:00") },
      { userId: "tirunesh", name: "Tirunesh", events: 2, spots: 3, arrived: 1, lastEventAt: at("24T06:00") },
    ]);
  });
});
