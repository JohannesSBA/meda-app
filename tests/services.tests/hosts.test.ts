// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { accountBans, adminActions, hostLimits, hostPayoutAccounts, users } from "@/lib/db/schema";
import { person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() } }));
const notifyOwner = vi.hoisted(() => vi.fn<(message: { subject: string; text: string }, options?: unknown) => Promise<void>>(async () => {}));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));

const { changeHostSelling, parseHostSellingChange } = await import("@/lib/hosts/service");

const NOW = new Date("2026-12-19T05:00:00Z");
const account = { chapaSubaccountId: "sub-1", bankCode: "946", bankName: "CBE", accountName: "ABEBE BIKILA", accountLast4: "1234" };

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(async () => {
  await close();
});
beforeEach(async () => {
  notifyOwner.mockClear();
  await db.delete(adminActions);
  await db.delete(hostLimits);
  await db.delete(hostPayoutAccounts);
  await db.delete(accountBans);
  await db.delete(users);
  await db.insert(users).values(person("host", "Abebe Bikila"));
});

async function logged() {
  return (await db.select({ action: adminActions.action, targetId: adminActions.targetId }).from(adminActions)).map((row) => row.action);
}

describe("changeHostSelling", () => {
  it("lifts and restores the new-host limit once each, logging both", async () => {
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "lift-caps", now: NOW })).toEqual({ ok: true });
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "lift-caps", now: NOW })).toEqual({ ok: false, reason: "unchanged" });
    expect(await db.select().from(hostLimits)).toMatchObject([{ userId: "host", capsLiftedAt: NOW, capsLiftedBy: "admin" }]);
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "restore-caps", now: NOW })).toEqual({ ok: true });
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "restore-caps", now: NOW })).toEqual({ ok: false, reason: "unchanged" });
    expect(await logged()).toEqual(["lift_host_caps", "restore_host_caps"]);
    // The owner hears about each change that happened, not the ones that changed nothing.
    expect(notifyOwner.mock.calls.map(([message]) => message.subject)).toEqual([
      "Admin lifted the new-host limit for Abebe Bikila",
      "Admin put the new-host limit back for Abebe Bikila",
    ]);
  });

  it("doesn't approve an account the host swapped in during the last 72 hours (MED-45)", async () => {
    const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 60 * 60 * 1000);
    const approve = () => changeHostSelling({ adminId: "admin", userId: "host", change: "approve-split", subaccountId: "sub-1", now: NOW });
    await db.insert(hostPayoutAccounts).values({ userId: "host", ...account, replacedAt: hoursAgo(71) });
    expect(await approve()).toEqual({ ok: false, reason: "unchanged" });
    await db.update(hostPayoutAccounts).set({ replacedAt: hoursAgo(72) });
    expect(await approve()).toEqual({ ok: true });
  });

  it("approves paying at checkout only for the payout account the admin saw", async () => {
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "approve-split", subaccountId: "sub-1", now: NOW })).toEqual({ ok: false, reason: "unchanged" });
    await db.insert(hostPayoutAccounts).values({ userId: "host", ...account });
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "approve-split", subaccountId: "sub-old", now: NOW })).toEqual({ ok: false, reason: "unchanged" });
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "approve-split", now: NOW })).toEqual({ ok: false, reason: "unchanged" });
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "approve-split", subaccountId: "sub-1", now: NOW })).toEqual({ ok: true });
    expect(await db.select().from(hostPayoutAccounts)).toMatchObject([{ splitApprovedAt: NOW, splitApprovedBy: "admin" }]);
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "revoke-split", now: NOW })).toEqual({ ok: true });
    expect(await db.select().from(hostPayoutAccounts)).toMatchObject([{ splitApprovedAt: null, splitApprovedBy: null }]);
    expect(await logged()).toEqual(["approve_split_payouts", "revoke_split_payouts"]);
  });

  it("gives a banned or unknown account nothing, but can still take back", async () => {
    expect(await changeHostSelling({ adminId: "admin", userId: "nobody", change: "lift-caps", now: NOW })).toEqual({ ok: false, reason: "no-account" });
    await db.insert(hostLimits).values({ userId: "host", capsLiftedAt: NOW, capsLiftedBy: "admin" });
    await db.insert(accountBans).values({ userId: "host", reason: "Fake events", bannedBy: "admin", bannedAt: NOW });
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "approve-split", subaccountId: "sub-1", now: NOW })).toEqual({ ok: false, reason: "banned" });
    expect(await changeHostSelling({ adminId: "admin", userId: "host", change: "restore-caps", now: NOW })).toEqual({ ok: true });
  });
});

describe("parseHostSellingChange", () => {
  it("accepts only the four changes", () => {
    expect(parseHostSellingChange("lift-caps")).toBe("lift-caps");
    expect(parseHostSellingChange("delete")).toBeNull();
    expect(parseHostSellingChange(null)).toBeNull();
  });
});
