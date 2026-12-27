// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import type { Database } from "@/lib/db/client";
import { directPayments, events, moneyEntries, organizationMembers, organizations, organizationSpaces, payments } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { bookingIncomeSantim, listMoneyEntries } from "@/lib/money/queries";
import { monthPeriod, type MoneyEntryInput } from "@/lib/money/rules";

const NOW = new Date("2026-12-24T12:00:00Z");
const water: MoneyEntryInput = { kind: "expense", category: "water", amountSantim: 80_000, method: "cash", day: "2026-12-20", spaceId: null, note: null };
const period = monthPeriod("2026-12");

let db: Database;
let close: () => Promise<void>;
let organizationId: string;
let otherId: string;
let pitch: string;
let othersPitch: string;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
const { recordMoney, removeMoney } = await import("@/lib/money/service");

const add = (entry: Partial<MoneyEntryInput> = {}, actorId = "owner") => recordMoney({ actorId, entry: { ...water, ...entry }, now: NOW });
const list = (id = organizationId) => listMoneyEntries(db, { organizationId: id, period });
const remove = (entryId: string, actorId = "owner") => removeMoney({ actorId, entryId, now: NOW });

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
beforeEach(async () => {
  await db.delete(directPayments);
  await db.delete(payments);
  await db.delete(events);
  await db.delete(organizations);
  await addPeople(db, "owner", "staff", "accountant", "other");
  const deal = { dealAmountSantim: 1, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  [organizationId, otherId] = [bole.id, other.id];
  await db.insert(organizationMembers).values([{ userId: "owner", organizationId, role: "owner" }, { userId: "staff", organizationId, role: "receptionist" }, { userId: "accountant", organizationId, role: "accountant" }, { userId: "other", organizationId: otherId, role: "owner" }]);
  const spaces = await db.insert(organizationSpaces).values([{ organizationId, name: "Near" }, { organizationId: otherId, name: "Theirs" }]).returning({ id: organizationSpaces.id });
  [pitch, othersPitch] = spaces.map(({ id }) => id);
});
afterAll(() => close());

describe("expenses and other income", () => {
  it("are written down and removed by those whose role allows it, and the row stays", async () => {
    for (const actor of ["staff", "nobody"]) expect(await add({}, actor)).toEqual({ ok: false, reason: "not-allowed" });
    expect(await add({ spaceId: pitch, note: "Tank" }, "accountant")).toEqual({ ok: true });
    const [entry, ...rest] = await list();
    expect(entry).toMatchObject({ category: "water", amountSantim: 80_000, day: "2026-12-20", spaceName: "Near", note: "Tank", recordedBy: expect.any(String) });
    expect(rest).toEqual([]);
    expect(await list(otherId)).toEqual([]);
    expect(await remove(entry.id, "staff")).toEqual({ ok: false, reason: "not-allowed" });
    expect(await remove(entry.id, "other")).toEqual({ ok: false, reason: "already-removed" });
    expect(await remove("nope")).toEqual({ ok: false, reason: "already-removed" });
    expect(await remove(entry.id)).toEqual({ ok: true });
    expect(await remove(entry.id)).toEqual({ ok: false, reason: "already-removed" });
    expect(await list()).toEqual([]);
    expect(await db.select().from(moneyEntries)).toEqual([expect.objectContaining({ removedAt: NOW, removedBy: "owner" })]);
  });

  it("can't be for someone else's pitch", async () => {
    for (const spaceId of [othersPitch, "nope"]) expect(await add({ spaceId })).toEqual({ ok: false, reason: "no-space" });
  });

  it("belong to the month they were paid in, newest first", async () => {
    for (const day of ["2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01"]) await add({ day });
    expect((await list()).map(({ day }) => day)).toEqual(["2026-12-31", "2026-12-01"]);
  });

  it("outlive the account of who wrote them down", async () => {
    await add();
    await deleteAccountData(db, { userId: "owner", now: NOW });
    expect(await list()).toEqual([expect.objectContaining({ recordedBy: null })]);
  });
});

it("counts what guests paid by the day they paid, without what was undone, refunded or went to Meda", async () => {
  const [{ id: eventId }, { id: theirs }] = await db
    .insert(events)
    .values(
      [organizationId, otherId].map((id) => ({ title: "Game", kind: "5-a-side" as const, venue: "Bole", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2027-01-10T13:00:00Z"), durationMinutes: 90, priceSantim: 10_000, capacity: 10, organizerId: "owner", organizationId: id, visibility: "link" as const })),
    )
    .returning({ id: events.id });
  const direct = { eventId, amountSantim: 10_000, method: "cash" as const, createdAt: NOW };
  await db.insert(directPayments).values([direct, { ...direct, amountSantim: 5_000 }, { ...direct, undoneAt: NOW }, { ...direct, createdAt: new Date("2026-12-31T21:00:00Z") }, { ...direct, eventId: theirs }]);
  const online = { eventId, amountSantim: 20_000, medaFeeSantim: 1_000, spots: 2, status: "paid" as const, verifiedAt: NOW };
  await db.insert(payments).values([{ ...online, txRef: "a" }, { ...online, txRef: "b", status: "refunded" }, { ...online, txRef: "c", verifiedAt: new Date("2026-11-30T20:59:00Z") }]);
  expect(await bookingIncomeSantim(db, { organizationId, period })).toBe(15_000 + 19_000);
  expect(await bookingIncomeSantim(db, { organizationId, period: monthPeriod("2026-10") })).toBe(0);
});
