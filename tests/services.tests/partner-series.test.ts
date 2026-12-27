// @vitest-environment node
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, eventSeries, featureFlags, hostPayoutAccounts, notifications, organizationMembers, organizations, userProfiles, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import type { NewEventInput } from "@/lib/events/new-event";
import { HOST_TERMS_VERSION } from "@/lib/hosts/terms";
import { parseEventsFilter } from "@/lib/organizations/event-filter";
import { listWorkspaceEvents } from "@/lib/organizations/workspace-queries";
import type { SeriesPattern } from "@/lib/series/rules";

/** A partner's recurring event (MED-53): one form, an ordinary event for every date. */

let db: Database;
let close: () => Promise<void>;
const notifyOwner = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError: vi.fn() }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => undefined }));

const { hostEvent, loadManageView } = await import("@/lib/events/service");

// A Tuesday, 15:00 in Addis Ababa.
const NOW = new Date("2026-12-22T12:00:00Z");
const input: NewEventInput = {
  title: "Weeknight 5-a-side",
  kind: "5-a-side",
  venue: "Bole pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-22T15:00:00Z"),
  durationMinutes: 90,
  priceSantim: 0,
  capacity: 10,
};
const repeats: SeriesPattern = { repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, startsOn: "2026-12-22", endsOn: null, maxDates: null };
let organizationId = "";

const host = (extra: object = {}, id = "staff") => hostEvent({ host: { id }, input, now: NOW, asPartner: true, visibility: "link", repeats, ...extra });
const allEvents = () => db.select().from(events).orderBy(asc(events.startsAt));
const setFlag = (enabled: boolean) => db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "recurring_events"));

beforeAll(async () => {
  ({ db, close } = await createTestDb({ enableChapa: true }));
});
beforeEach(async () => {
  notifyOwner.mockClear();
  await db.delete(events);
  await db.delete(eventSeries);
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, person("owner", "Tirunesh Dibaba"), "staff", "outsider", "other");
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other", organizationId: other.id, role: "owner" },
  ]);
  await setFlag(true);
});
afterAll(() => close());

describe("setting one up", () => {
  it("makes an event of every Tuesday and Thursday at 18:00 for 12 weeks", async () => {
    const result = await host({ input: { ...input, priceSantim: 12_000, payment: "direct" } });
    const rows = await allEvents();
    expect(rows).toHaveLength(25);
    expect(rows.slice(0, 3).map((row) => row.startsAt.toISOString())).toEqual(["2026-12-22T15:00:00.000Z", "2026-12-24T15:00:00.000Z", "2026-12-29T15:00:00.000Z"]);
    expect(rows.map((row) => row.seriesDate)).toEqual(rows.map((row) => row.startsAt.toISOString().slice(0, 10)));
    expect(new Set(rows.map((row) => row.seriesId)).size).toBe(1);
    for (const row of rows) expect(row).toMatchObject({ title: input.title, organizationId, organizerId: "owner", visibility: "link", payment: "direct", priceSantim: 12_000, capacity: 10, reviewHeldAt: null });
    expect(result).toEqual({ ok: true, eventId: rows[0].id, organizationId, inReview: [] });
    expect(await db.select().from(eventSeries)).toEqual([expect.objectContaining({ ...repeats, organizationId, startTime: "18:00:00", title: input.title, payment: "direct" })]);
  });

  it("is only for partners, while it's switched on, and writes nothing when refused", async () => {
    expect(await host({ asPartner: false }, "outsider")).toEqual({ ok: false, reason: "not-partner" });
    await db.update(organizations).set({ pausedAt: NOW }).where(eq(organizations.id, organizationId));
    expect(await host()).toEqual({ ok: false, reason: "paused" });
    await db.update(organizations).set({ pausedAt: null }).where(eq(organizations.id, organizationId));
    await setFlag(false);
    expect(await host()).toEqual({ ok: false, reason: "feature-disabled" });
    expect(await allEvents()).toEqual([]);
    expect(await db.select().from(eventSeries)).toEqual([]);
    expect(await host({ repeats: undefined })).toMatchObject({ ok: true });
  });
});

describe("selling the dates on Meda", () => {
  const paid = { input: { ...input, priceSantim: 10_000, payment: "online" as const } };
  const payoutAccount = { userId: "owner", bankCode: "656", bankName: "Awash", accountName: "Tirunesh Dibaba Kenene", accountLast4: "4321", chapaSubaccountId: "sub-1" };

  beforeEach(async () => {
    await db.insert(userProfiles).values({ userId: "owner", hostTermsVersion: HOST_TERMS_VERSION, hostTermsAcceptedAt: NOW });
    await db.insert(hostPayoutAccounts).values(payoutAccount);
  });

  it("counts every date against a new host's cap", async () => {
    const refused = await host(paid);
    if (refused.ok || refused.reason !== "cannot-sell") throw new Error("expected a refusal");
    expect(refused.errors.capacity).toMatch(/25 dates.*up to 50 spots/);
    const perDate = { input: { ...paid.input, capacity: 2, priceSantim: 60_000 } };
    const tooDear = await host(perDate);
    if (tooDear.ok || tooDear.reason !== "cannot-sell") throw new Error("expected a refusal");
    expect(tooDear.errors.priceEtb).toMatch(/25 dates.*up to 25,000 ETB/);
    expect(await allEvents()).toEqual([]);
  });

  it("checks a series once: every date waits for an admin, and the host and the owner of Meda hear about it once", async () => {
    const result = await host({ ...paid, repeats: { ...repeats, maxDates: 4 } });
    expect(result).toMatchObject({ ok: true, inReview: ["many-paid-events"] });
    expect((await allEvents()).map((row) => row.reviewHeldAt)).toEqual([NOW, NOW, NOW, NOW]);
    expect(await db.select().from(notifications)).toEqual([expect.objectContaining({ userId: "owner", kind: "event_in_review" })]);
    expect(notifyOwner).toHaveBeenCalledTimes(1);
  });

  it("has no cap or review for a partner approved for split payouts", async () => {
    await db.update(hostPayoutAccounts).set({ splitApprovedAt: NOW, splitApprovedBy: "admin" });
    expect(await host(paid)).toMatchObject({ ok: true, inReview: [] });
    expect(await allEvents()).toHaveLength(25);
  });
});

it("shows the pattern on each date, and the workspace can list one series", async () => {
  const result = await host({ repeats: { ...repeats, maxDates: 3 } });
  if (!result.ok) throw new Error(result.reason);
  await host({ repeats: undefined, input: { ...input, title: "One-off" } });
  const [{ seriesId }] = await allEvents();
  expect((await loadManageView({ eventId: result.eventId, hostId: "owner", now: NOW }))?.series).toMatchObject({ id: seriesId, weekdays: [2, 4], maxDates: 3 });
  const list = (view: "upcoming" | "past", seriesOnly?: string | null) => listWorkspaceEvents(db, { organizationId, filter: { ...parseEventsFilter({ view }), seriesId: seriesOnly ?? null }, page: 1, now: NOW });
  expect((await list("upcoming")).items).toHaveLength(4);
  expect((await list("upcoming", seriesId)).items.map((event) => event.title)).toEqual(Array(3).fill(input.title));
  expect((await list("past", seriesId)).items).toEqual([]);
});

describe("the database", () => {
  it("never holds one date of a series twice, and refuses a pattern that isn't whole", async () => {
    await host({ repeats: { ...repeats, maxDates: 2 } });
    const [first] = await allEvents();
    await expect(db.insert(events).values({ ...first, id: randomUUID() })).rejects.toThrow();
    const [series] = await db.select().from(eventSeries);
    for (const broken of [{ intervalWeeks: null }, { intervalWeeks: 5 }, { monthWeek: 1 }, { weekdays: [] }, { weekdays: [8] }, { repeats: "monthly" as const }, { endsOn: "2027-01-01" }]) {
      await expect(db.insert(eventSeries).values({ ...series, id: randomUUID(), ...broken }), JSON.stringify(broken)).rejects.toThrow();
    }
  });
});
