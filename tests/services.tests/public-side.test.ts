// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { reserveSpots } from "@/lib/bookings/reserve";
import type { Database } from "@/lib/db/client";
import { bookings, events, featureFlags, organizationInvites, organizationMembers, organizations, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { countHold } from "@/tests/support/test-limits";

/** Everything the `public_marketplace` flag holds back (MED-59), against a real database with the flag off. */

let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.hoisted(() => vi.fn());
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner: vi.fn() }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError: vi.fn() }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => sendEmail }));
vi.stubEnv("APP_URL", "https://meda.test");

const { canUsePublicSide, requirePublicSide } = await import("@/lib/public-side");
const { isSignUpOpen, maySignUp } = await import("@/lib/auth/sign-up-access");
const { cancelEvent, hostEvent, loadCanOpenEvent, loadEventDetails } = await import("@/lib/events/service");
const { reportEvent } = await import("@/lib/reports/service");
const { GET: searchMore } = await import("@/app/api/events/search/route");
const { GET: inArea } = await import("@/app/api/events/in-area/route");
const { GET: hostedMore } = await import("@/app/api/people/[userId]/events/route");

const NOW = new Date("2026-12-22T12:00:00Z");
const input = {
  title: "Friday 5-a-side",
  kind: "5-a-side" as const,
  venue: "Bole pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2099-12-25T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 0,
  capacity: 10,
};
let organizationId = "";
let eventId = "";

const setPublicSide = (enabled: boolean) => db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "public_marketplace"));
const signIn = (id: string | null) => signedInUser.mockResolvedValue(id && { id });
const book = (id: string) => reserveSpots(db, { countHold, eventId, user: { id }, spots: 1, now: NOW });

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
beforeEach(async () => {
  sendEmail.mockReset();
  await setPublicSide(false);
  await db.delete(events);
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, "owner", "host", "guest", "stranger", { id: "admin", name: "Admin", email: "admin@example.com", role: "admin", twoFactorEnabled: true });
  [{ id: organizationId }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
  await db.insert(organizationMembers).values({ userId: "owner", organizationId, role: "owner" });
  [{ id: eventId }] = await db.insert(events).values({ ...input, organizerId: "host" }).returning({ id: events.id });
  signIn(null);
});
afterAll(async () => {
  await close();
});

describe("pages and routes", () => {
  const routes = {
    search: () => searchMore(new Request(`http://localhost/api/events/search?after=2026-12-01T00:00:00.000Z_${eventId}`)),
    map: () => inArea(new Request("http://localhost/api/events/in-area?bbox=8.9,38.6,9.1,38.9")),
    hosted: () => hostedMore(new Request("http://localhost/api/people/host/events"), { params: Promise.resolve({ userId: "host" }) }),
  };

  it("are not found for visitors and regular accounts, and are never cached", async () => {
    for (const viewer of [null, "stranger", "owner"]) {
      signIn(viewer);
      await expect(requirePublicSide()).rejects.toThrow("NOT FOUND");
      for (const [name, ask] of Object.entries(routes)) {
        const response = await ask();
        expect(response.status, `${name} as ${viewer}`).toBe(404);
        expect(response.headers.get("Cache-Control")).toBe("no-store");
      }
    }
  });

  it("stay open to admins, without a shared cache keeping what they saw", async () => {
    signIn("admin");
    await expect(requirePublicSide()).resolves.toBeUndefined();
    const map = await routes.map();
    expect((await map.json()).events).toHaveLength(1);
    expect(map.headers.get("Cache-Control")).toBe("no-store");
  });

  it("open for everyone once the flag is on", async () => {
    await setPublicSide(true);
    expect(await canUsePublicSide()).toBe(true);
    expect((await routes.map()).headers.get("Cache-Control")).toContain("s-maxage");
  });
});

describe("one event", () => {
  const canOpen = async (id: string | null) => {
    const details = await loadEventDetails(eventId);
    return loadCanOpenEvent(details!.event, id);
  };

  it("opens only for its host, guests who booked and admins", async () => {
    await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, status: "confirmed" });
    expect([await canOpen("host"), await canOpen("guest"), await canOpen("admin")]).toEqual([true, true, true]);
    expect([await canOpen("stranger"), await canOpen(null)]).toEqual([false, false]);
    await setPublicSide(true);
    expect(await canOpen(null)).toBe(true);
  });

  it("can't be booked or reported by anyone new, and says no more than that it isn't there", async () => {
    expect(await book("stranger")).toEqual({ ok: false, reason: "not-found" });
    expect(await reportEvent({ userId: "stranger", eventId, reason: "fake", note: "", now: NOW })).toEqual({ ok: false, reason: "not-found" });
    expect(await db.select().from(bookings)).toEqual([]);
    await setPublicSide(true);
    expect(await book("stranger")).toMatchObject({ ok: true, status: "confirmed" });
  });

  it("keeps what its host chose, for when the public side opens", async () => {
    expect((await loadEventDetails(eventId))?.event.visibility).toBe("private");
    expect((await db.select().from(events))[0].visibility).toBe("public");
  });

  it("points guests to other events in the cancellation email only when there are some to browse", async () => {
    await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, status: "confirmed" });
    await cancelEvent({ eventId, hostId: "host", now: NOW });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].text).toContain("Friday 5-a-side is cancelled");
    expect(sendEmail.mock.calls[0][0].text).not.toContain("Find another event");
  });
});

describe("adding events", () => {
  it("is for partners and admins only", async () => {
    expect(await hostEvent({ host: { id: "stranger" }, input, now: NOW })).toEqual({ ok: false, reason: "not-open" });
    expect(await hostEvent({ host: { id: "owner" }, input, now: NOW, asPartner: true })).toMatchObject({ ok: true, organizationId });
    expect(await hostEvent({ host: { id: "admin" }, input, now: NOW })).toMatchObject({ ok: true, organizationId: null });
    await setPublicSide(true);
    expect(await hostEvent({ host: { id: "stranger" }, input, now: NOW })).toMatchObject({ ok: true });
  });
});

describe("sign-up", () => {
  const invite = (email: string, expiresAt: Date) => db.insert(organizationInvites).values({ organizationId, role: "manager", email, codeHash: `hash-${email}`, expiresAt });

  it("needs a partner invite that still works", async () => {
    await invite("new@pitch.et", new Date(NOW.getTime() + 1));
    await invite("late@pitch.et", NOW);
    expect(await isSignUpOpen()).toBe(false);
    expect(await maySignUp({ email: "New@pitch.et", now: NOW })).toBe(true);
    expect(await maySignUp({ email: "late@pitch.et", now: NOW })).toBe(false);
    expect(await maySignUp({ email: "stranger@pitch.et", now: NOW })).toBe(false);
  });

  it("is open to anyone with the flag on, or until Meda has its first admin", async () => {
    await setPublicSide(true);
    expect(await maySignUp({ email: "stranger@pitch.et", now: NOW })).toBe(true);
    await setPublicSide(false);
    await db.delete(users).where(eq(users.id, "admin"));
    expect(await maySignUp({ email: "stranger@pitch.et", now: NOW })).toBe(true);
  });
});
