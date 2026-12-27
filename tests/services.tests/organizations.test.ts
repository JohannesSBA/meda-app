// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { featureFlags, organizations } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { EmailMessage } from "@/lib/email/send-email";

let db: Database;
let close: () => Promise<void>;
const send = vi.fn();
const sender = vi.fn();
const reportError = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => sender() }));

const { acceptPartnerInvite, addPartner, changePartner, inviteOwner, loadInviteOnTheWay, loadPartner, loadPartnerInvite, loadPartners } = await import("@/lib/organizations/service");

const NOW = new Date("2026-12-22T22:30:00Z");
const INPUT = { name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month", paidUntil: null, notes: null, email: "owner@pitch.et" } as const;
const OWNER = { id: "owner-1", email: "owner@pitch.et", emailVerified: true, createdAt: NOW };

function sentCode(): string {
  const { text } = send.mock.lastCall![0] as EmailMessage;
  return /\/partner-invite\/([\w-]+)/.exec(text)![1];
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "owner-1");
  await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "partner_workspace"));
});
beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://meda.example");
  sender.mockReturnValue(send);
  send.mockResolvedValue({ id: "1" });
  await db.delete(organizations);
});
afterAll(() => close());

describe("partner service", () => {
  it("emails a link that takes the owner from sign-up to accepted", async () => {
    const added = await addPartner({ adminId: "admin", input: INPUT, now: NOW });
    expect(added).toMatchObject({ ok: true, emailed: true });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "owner@pitch.et", subject: "Set up Bole pitch on Meda" }));
    const code = sentCode();
    const view = (user: typeof OWNER | null) => loadPartnerInvite({ code, user, now: NOW });
    expect(await view(null)).toEqual({ state: "sign-up", role: "owner", organizationName: "Bole pitch", email: "owner@pitch.et" });
    expect(await loadInviteOnTheWay(`/partner-invite/${code}`, NOW)).toMatchObject({ organizationName: "Bole pitch", email: "owner@pitch.et" });
    for (const other of [null, "/events", "/partner-invite/not-a-code", "/partner-invite/%zz"]) expect(await loadInviteOnTheWay(other, NOW), String(other)).toBeNull();
    const later = new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000);
    expect(await loadPartnerInvite({ code, user: null, now: later })).toEqual({ state: "expired", organizationName: "Bole pitch", role: "owner" });
    expect(await loadInviteOnTheWay(`/partner-invite/${code}`, later)).toBeNull();
    expect(await view(OWNER)).toMatchObject({ state: "ready" });
    expect(await acceptPartnerInvite({ code, user: OWNER, now: NOW })).toMatchObject({ ok: true });
    expect(await view(OWNER)).toEqual({ state: "accepted", organizationName: "Bole pitch" });
    expect(await view(null)).toEqual({ state: "invalid" });
  });

  it("keeps the partner when the email fails or is off, and says it didn't go out", async () => {
    send.mockRejectedValueOnce(new Error("Resend is down"));
    const added = await addPartner({ adminId: "admin", input: INPUT, now: NOW });
    expect(added).toMatchObject({ ok: true, emailed: false });
    expect(reportError).toHaveBeenCalledOnce();
    if (!added.ok) return;
    sender.mockReturnValue(undefined);
    expect(await inviteOwner({ adminId: "admin", organizationId: added.organizationId, seen: NOW.toISOString(), email: INPUT.email, now: NOW })).toEqual({ ok: true, emailed: false });
    expect((await loadPartners({ page: 1, now: NOW })).partners.items).toHaveLength(1);
  });

  it("hides what an invite is for while the feature is off", async () => {
    await addPartner({ adminId: "admin", input: INPUT, now: NOW });
    await db.update(featureFlags).set({ enabled: false }).where(eq(featureFlags.key, "partner_workspace"));
    try {
      expect(await loadPartnerInvite({ code: sentCode(), user: null, now: NOW })).toEqual({ state: "closed" });
      expect((await loadPartners({ page: 1, now: NOW })).isOpen).toBe(false);
    } finally {
      await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "partner_workspace"));
    }
  });

  it("counts a payment from the day it is in Addis Ababa, and answers malformed ids", async () => {
    const added = await addPartner({ adminId: "admin", input: INPUT, now: NOW });
    if (!added.ok) throw new Error(added.reason);
    const { organizationId } = added;
    // 22:30 UTC on the 22nd is already the 23rd in Addis Ababa.
    expect(await changePartner({ adminId: "admin", organizationId, seen: NOW.toISOString(), change: { kind: "payment" }, now: NOW })).toEqual({ ok: true });
    expect((await loadPartner(organizationId))?.paidUntil).toBe("2027-01-23");
    expect(await loadPartner("not-an-id")).toBeNull();
    expect(await changePartner({ adminId: "admin", organizationId: "x", seen: "", change: { kind: "pause" }, now: NOW })).toEqual({ ok: false, reason: "no-partner" });
    expect(await inviteOwner({ adminId: "admin", organizationId: "x", seen: NOW.toISOString(), email: "a@b.et", now: NOW })).toEqual({ ok: false, reason: "no-partner" });
  });
});
