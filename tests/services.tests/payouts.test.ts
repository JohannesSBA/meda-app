// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { adminActions, hostPayoutAccounts, hostPayouts } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { ChapaError, type PayoutGateway } from "@/lib/payments/chapa";

let db: Database;
let close: () => Promise<void>;
const reportError = vi.hoisted(() => vi.fn());
const chapa = vi.hoisted(() => ({ listBanks: vi.fn<PayoutGateway["listBanks"]>(), createSubaccount: vi.fn<PayoutGateway["createSubaccount"]>() }));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
const checkLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/limits/service", () => ({ checkLimit }));
const notifyOwner = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError, logger: { info: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
vi.mock("@/lib/payments/chapa", async (original) => ({
  ...(await original<typeof import("@/lib/payments/chapa")>()),
  createChapaGateway: () => chapa,
}));

const { addPayoutAccount, loadPayoutSettings, reviewHeldPayout } = await import("@/lib/payouts/service");

const NOW = new Date("2026-12-18T10:00:00Z");
const host = { id: "host-1", name: "Abebe Bikila" };
const raw = { bankCode: "128", accountName: "Abebe Bikila", accountNumber: "1000 1234 56789" };

beforeAll(async () => {
  ({ db, close } = await createTestDb({ enableChapa: true }));
  await addPeople(db, "host-1", "admin-1");
});

afterAll(async () => {
  await close();
});

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("CHAPA_SECRET_KEY", "CHASECK_TEST-x");
  vi.stubEnv("MEDA_FEE_PERCENT", "5");
  checkLimit.mockResolvedValue({ ok: true });
  await db.delete(hostPayoutAccounts);
  chapa.listBanks.mockResolvedValue([{ code: "128", name: "Commercial Bank of Ethiopia" }]);
  chapa.createSubaccount.mockResolvedValue({ subaccountId: "sub-1" });
});

describe("addPayoutAccount", () => {
  it("registers the account with Chapa at Meda's fee and keeps only its last four digits", async () => {
    expect(await addPayoutAccount({ host, raw, now: NOW })).toEqual({ ok: true, replaced: false });
    expect(chapa.createSubaccount).toHaveBeenCalledWith({
      bankCode: "128",
      accountNumber: "1000123456789",
      accountName: "Abebe Bikila",
      businessName: "Abebe Bikila on Meda",
      medaShare: 0.05,
    });
    const rows = await db.select().from(hostPayoutAccounts);
    expect(rows).toEqual([
      expect.objectContaining({ userId: "host-1", chapaSubaccountId: "sub-1", bankName: "Commercial Bank of Ethiopia", accountLast4: "6789" }),
    ]);
    expect(JSON.stringify(rows)).not.toContain("1000123456789");
  });

  it("refuses wrong details before asking Chapa", async () => {
    expect(await addPayoutAccount({ host, raw: { ...raw, bankCode: "999" }, now: NOW })).toEqual({ ok: false, reason: "invalid", fields: ["bankCode"] });
    // A typo doesn't use up one of the day's changes.
    expect(checkLimit).not.toHaveBeenCalled();
    expect(chapa.createSubaccount).not.toHaveBeenCalled();
  });

  it("asks Chapa nothing after too many changes in a day", async () => {
    checkLimit.mockResolvedValue({ ok: false, waitMinutes: 600 });
    expect(await addPayoutAccount({ host, raw, now: NOW })).toEqual({ ok: false, reason: "too-many-tries", waitMinutes: 600 });
    expect(checkLimit).toHaveBeenCalledWith("changeBankAccount", { account: "host-1" });
    expect(chapa.createSubaccount).not.toHaveBeenCalled();
  });

  it("reports and returns Chapa's refusal, saving nothing", async () => {
    chapa.createSubaccount.mockRejectedValue(new ChapaError("Chapa refused the bank account: Invalid account", 400));
    expect(await addPayoutAccount({ host, raw, now: NOW })).toEqual({ ok: false, reason: "chapa-refused" });
    expect(reportError).toHaveBeenCalledWith(expect.any(ChapaError), expect.objectContaining({ operation: "payouts.add_account", userId: "host-1" }));
    expect(await db.select().from(hostPayoutAccounts)).toEqual([]);
  });

  it("says when payments are off or the bank list can't be had", async () => {
    chapa.listBanks.mockRejectedValue(new ChapaError("down", 503));
    expect(await addPayoutAccount({ host, raw, now: NOW })).toEqual({ ok: false, reason: "banks-unavailable" });
    vi.stubEnv("CHAPA_SECRET_KEY", "");
    expect(await addPayoutAccount({ host, raw, now: NOW })).toEqual({ ok: false, reason: "payments-off" });
  });
});

describe("loadPayoutSettings", () => {
  it("shows the account, banks and fee, and copes without the bank list", async () => {
    vi.stubEnv("MEDA_FEE_PERCENT", "7.5");
    expect(await loadPayoutSettings("host-1")).toEqual({
      paymentsOn: true,
      account: null,
      banks: [{ code: "128", name: "Commercial Bank of Ethiopia" }],
      feeBasisPoints: 750,
    });
    chapa.listBanks.mockRejectedValue(new ChapaError("down", 503));
    expect(await loadPayoutSettings("host-1")).toMatchObject({ banks: null });
    vi.stubEnv("CHAPA_SECRET_KEY", "");
    expect(await loadPayoutSettings("host-1")).toEqual({ paymentsOn: false });
  });
});

describe("reviewHeldPayout", () => {
  it("releases a payout under review once, logs it and tells the owner", async () => {
    const [{ id }] = await db
      .insert(hostPayouts)
      .values({ hostId: "host-1", amountSantim: 9500, feeSantim: 500, status: "review", reviewReason: "few-check-ins", dueAt: NOW })
      .returning({ id: hostPayouts.id });
    expect(await reviewHeldPayout({ payoutId: id, adminId: "admin-1", release: true, now: NOW })).toEqual({ ok: true });
    expect(await reviewHeldPayout({ payoutId: id, adminId: "admin-1", release: false, now: NOW })).toEqual({ ok: false, reason: "not-in-review" });
    const [payout] = await db.select().from(hostPayouts);
    expect(payout).toMatchObject({ status: "due", reviewedBy: "admin-1" });
    expect(await db.select({ action: adminActions.action, targetId: adminActions.targetId }).from(adminActions)).toEqual([{ action: "release_payout", targetId: id }]);
    expect(notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ subject: "Admin released a host payout" }), expect.anything());
  });
});
