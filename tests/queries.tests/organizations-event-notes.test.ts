// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { eventNotes, events, organizationMembers, organizations, users } from "@/lib/db/schema";
import { addPeople, person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";
import { findEventNote, saveEventNote } from "@/lib/organizations/event-notes";

const NOW = new Date("2026-12-22T12:00:00Z");
const LATER = new Date("2026-12-22T13:00:00Z");
let db: Database;
let close: () => Promise<void>;
let organizationId = "";
let otherId = "";
let eventId = "";

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "owner", person("staff", "Dawit Staff"), "other", "regular");
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  // Paused: a partner's notes stay its own to keep.
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch", pausedAt: NOW }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  otherId = other.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other", organizationId: otherId, role: "owner" },
  ]);
  const past = { title: "Old", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 9, longitude: 38, startsAt: new Date("2026-12-01T12:00:00Z"), durationMinutes: 60, priceSantim: 0, capacity: 10, organizerId: "owner" } as const;
  [{ id: eventId }] = await db.insert(events).values({ ...past, organizationId, cancelledAt: NOW }).returning({ id: events.id });
});
beforeEach(() => db.delete(eventNotes));
afterAll(() => close());

const save = (body: string, extra: { actorId?: string; seen?: Date | null; now?: Date } = {}) => saveEventNote(db, { eventId, actorId: "staff", body, seen: null, now: NOW, ...extra });
const find = () => findEventNote(db, { organizationId, eventId });

it("saves, changes and removes a note, and says who saved it last", async () => {
  expect(await find()).toBeNull();
  expect(await save("Lights failed")).toEqual({ ok: true });
  expect(await find()).toEqual({ body: "Lights failed", by: "Dawit Staff", updatedAt: NOW });
  expect(await save("Lights fixed", { actorId: "owner", seen: NOW, now: LATER })).toEqual({ ok: true });
  expect(await find()).toEqual({ body: "Lights fixed", by: "owner", updatedAt: LATER });
  expect(await save("", { seen: LATER })).toEqual({ ok: true });
  expect(await find()).toBeNull();
  expect(await save("")).toEqual({ ok: true });
});

it("never writes over a note a colleague changed meanwhile", async () => {
  const [first, second] = await Promise.all([save("Mine"), save("Theirs", { actorId: "owner", now: LATER })]);
  expect([first.ok, second.ok].sort()).toEqual([false, true]);
  const kept = await find();
  expect([first, second].find((result) => !result.ok)).toEqual({ ok: false, reason: "changed", current: { body: kept?.body, updatedAt: kept?.updatedAt } });
  await db.delete(eventNotes);
  expect(await save("Mine", { seen: NOW })).toEqual({ ok: false, reason: "changed", current: null });
});

it("is only for the partner's own team", async () => {
  await save("Ours");
  for (const actorId of ["other", "regular"]) expect(await save("Hi", { actorId, seen: NOW })).toEqual({ ok: false, reason: "not-yours" });
  expect(await findEventNote(db, { organizationId: otherId, eventId })).toBeNull();
});

it("stays without a name when whoever wrote it deletes their account", async () => {
  await addPeople(db, "leaver");
  await db.insert(eventNotes).values({ eventId, body: "Kept", updatedBy: "leaver", updatedAt: NOW });
  await db.delete(users).where(eq(users.id, "leaver"));
  expect(await find()).toEqual({ body: "Kept", by: null, updatedAt: NOW });
});
