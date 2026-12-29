// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { bookings, events, featureFlags, organizations, payments } from "@/lib/db/schema";
import { reserveSpots } from "@/lib/bookings/reserve";
import { countHold } from "@/tests/support/test-limits";
import { startCheckout } from "@/lib/payments/checkout";
import type { PaymentGateway } from "@/lib/payments/chapa";
import { checkHostCanSell } from "@/lib/hosts/check";
let database: Awaited<ReturnType<typeof createTestDb>>;
const factory = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/client", () => ({ getDb: () => database.db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError: vi.fn() }));
vi.mock("@/lib/payments/chapa", async (original) => ({ ...(await original<typeof import("@/lib/payments/chapa")>()), createChapaGateway: factory }));
const { payForBooking } = await import("@/lib/payments/service");
const { addPayoutAccount, loadPayoutSettings } = await import("@/lib/payouts/service");
const now = new Date("2099-01-01T00:00:00Z");
const user = { id: "guest", name: "Guest", email: "guest@example.com" };
beforeAll(async () => { database = await createTestDb({ openPublicSide: true }); await addPeople(database.db, "guest"); });
afterAll(async () => { await database.close(); vi.unstubAllEnvs(); });
beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("CHAPA_SECRET_KEY", "test-placeholder");
  await database.db.update(featureFlags).set({ enabled: false }).where(eq(featureFlags.key, "chapa_payments"));
});
it("refuses direct new-payment and payout setup operations before gateway creation or database effects", async () => {
  const { db } = database;
  const [event] = await db.insert(events).values({ title: "Paid event", kind: "running", venue: "Park", area: "Bole", latitude: 9, longitude: 38, startsAt: new Date("2099-01-02T00:00:00Z"), durationMinutes: 60, priceSantim: 10000, capacity: 10, organizerId: "host" }).returning();
  expect(await reserveSpots(db, { countHold, eventId: event.id, user, spots: 1, now })).toEqual({ ok: false, reason: "payments-off" });
  const gateway = { startCheckout: vi.fn<PaymentGateway["startCheckout"]>(), verify: vi.fn<PaymentGateway["verify"]>() };
  expect(await startCheckout(db, gateway, { payer: user, eventId: event.id, now, urls: () => ({ returnUrl: "x", callbackUrl: "x" }), feeBasisPoints: 500 })).toEqual({ ok: false, reason: "payments-off" });
  expect(await payForBooking({ payer: user, eventId: event.id, now })).toEqual({ ok: false, reason: "payments-off" });
  expect(await loadPayoutSettings("host")).toEqual({ paymentsOn: false });
  expect(await addPayoutAccount({ host: user, raw: { bankCode: "x", accountName: "x", accountNumber: "x" }, now })).toEqual({ ok: false, reason: "payments-off" });
  expect(await checkHostCanSell(db, { hostId: "host", input: { capacity: 10, priceSantim: 10000 }, now })).toMatchObject({ priceEtb: expect.any(String) });
  expect(factory).not.toHaveBeenCalled();
  expect(gateway.startCheckout).not.toHaveBeenCalled();
  expect(await db.select().from(bookings)).toHaveLength(0);
  expect(await db.select().from(payments)).toHaveLength(0);
  await db.update(events).set({ priceSantim: 0 }).where(eq(events.id, event.id));
  expect(await reserveSpots(db, { countHold, eventId: event.id, user, spots: 1, now })).toMatchObject({ ok: true, status: "confirmed" });
});

it("doesn't tell an outsider that a private paid event exists", async () => {
  const { db } = database;
  const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Arena", dealAmountSantim: 500000, dealPeriod: "month" }).returning({ id: organizations.id });
  const [event] = await db.insert(events).values({ title: "Private paid event", kind: "running", venue: "Park", area: "Bole", latitude: 9, longitude: 38, startsAt: new Date("2099-01-02T00:00:00Z"), durationMinutes: 60, priceSantim: 10000, capacity: 10, organizerId: "owner", organizationId, visibility: "private" }).returning();
  expect(await reserveSpots(db, { countHold, eventId: event.id, user, spots: 1, now })).toEqual({ ok: false, reason: "not-found" });
});
