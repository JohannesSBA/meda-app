import "server-only";
import { featureEnabled } from "@/lib/feature-flags/service";
import { getDb } from "@/lib/db/client";
import { logger, reportError, withErrorReporting } from "@/lib/errors";
import { checkLimit } from "@/lib/limits/service";
import { ChapaError, createChapaGateway, readChapaConfig, type ChapaBank, type PayoutGateway } from "@/lib/payments/chapa";
import { recordAdminAction } from "@/lib/admin/queries";
import { formatEtb } from "@/lib/format";
import { notifyOwner } from "@/lib/notify-owner";
import { ADMIN_ROUTES } from "@/lib/routes";
import { eventEarnings, findHostPayout, findPayoutAccount, listPayoutsForReview, reviewPayout, savePayoutAccount, type PayoutForReview } from "@/lib/payouts/queries";
import { bankHoldUntil, hostPayoutStage, readPayoutPolicy, type HostPayoutStage } from "@/lib/payouts/release";
import { chapaSplitValue, lastFour, parsePayoutAccount, readFeeBasisPoints, type Earnings, type PayoutAccountField } from "@/lib/payouts/rules";
import type { HostPayoutAccountRow } from "@/lib/db/schema";

/** Host payouts (issue #59): the "Getting paid" settings and a host's earnings per event. */

function gateway(): PayoutGateway | null {
  const config = readChapaConfig();
  return config ? createChapaGateway(config) : null;
}

/** Chapa's banks, or null when Chapa can't be asked (reported, so the page can still render). */
async function banksOrNull(chapa: PayoutGateway, userId: string): Promise<ChapaBank[] | null> {
  try {
    return await chapa.listBanks();
  } catch (error) {
    await reportError(error, { operation: "payouts.list_banks", userId });
    return null;
  }
}

export type PayoutSettings =
  | { paymentsOn: false }
  | { paymentsOn: true; account: HostPayoutAccountRow | null; banks: ChapaBank[] | null; feeBasisPoints: number };

/** What the "Getting paid" settings section shows the host. */
export const loadPayoutSettings = withErrorReporting(
  (userId: string) => ({ operation: "payouts.settings", userId }),
  async (userId: string): Promise<PayoutSettings> => {
    if (!(await featureEnabled("chapa_payments"))) return { paymentsOn: false };
    const chapa = gateway();
    if (!chapa) return { paymentsOn: false };
    const [account, banks] = await Promise.all([findPayoutAccount(getDb(), userId), banksOrNull(chapa, userId)]);
    return { paymentsOn: true, account, banks, feeBasisPoints: readFeeBasisPoints() };
  },
);

export type AddPayoutAccountResult =
  | { ok: true; replaced: boolean }
  | { ok: false; reason: "invalid"; fields: PayoutAccountField[] }
  | { ok: false; reason: "too-many-tries"; waitMinutes: number }
  | { ok: false; reason: "payments-off" | "banks-unavailable" | "chapa-refused" };

/**
 * Registers the host's bank account with Chapa as a subaccount and saves it, replacing any
 * earlier one. Only the account number's last four digits are kept. A refusal from Chapa (a
 * wrong account number, say) is reported and returned, so the host can correct it.
 */
export const addPayoutAccount = withErrorReporting(
  ({ host }: { host: { id: string; name: string }; raw: Record<string, unknown>; now: Date }) => ({ operation: "payouts.add_account", userId: host.id }),
  async ({ host, raw, now }: { host: { id: string; name: string }; raw: { bankCode: unknown; accountName: unknown; accountNumber: unknown }; now: Date }): Promise<AddPayoutAccountResult> => {
    if (!(await featureEnabled("chapa_payments"))) return { ok: false, reason: "payments-off" };
    const chapa = gateway();
    if (!chapa) return { ok: false, reason: "payments-off" };
    const banks = await banksOrNull(chapa, host.id);
    if (!banks) return { ok: false, reason: "banks-unavailable" };
    const parsed = parsePayoutAccount(raw, new Set(banks.map((bank) => bank.code)));
    if (!parsed.ok) return { ok: false, reason: "invalid", fields: parsed.fields };
    const { bankCode, accountName, accountNumber } = parsed.input;
    // Counted only now, so a missed field doesn't use up a try (MED-40).
    const limit = await checkLimit("changeBankAccount", { account: host.id });
    if (!limit.ok) return { ok: false, reason: "too-many-tries", waitMinutes: limit.waitMinutes };

    let subaccountId: string;
    try {
      ({ subaccountId } = await chapa.createSubaccount({
        bankCode,
        accountNumber,
        accountName,
        businessName: `${host.name || accountName} on Meda`,
        medaShare: chapaSplitValue(readFeeBasisPoints()),
      }));
    } catch (error) {
      if (!(error instanceof ChapaError)) throw error;
      await reportError(error, { operation: "payouts.add_account", userId: host.id, details: { bankCode } });
      return { ok: false, reason: "chapa-refused" };
    }
    const bankName = banks.find((bank) => bank.code === bankCode)?.name ?? bankCode;
    const { replaced } = await savePayoutAccount(getDb(), {
      userId: host.id,
      chapaSubaccountId: subaccountId,
      bankCode,
      bankName,
      accountName,
      accountLast4: lastFour(accountNumber),
      now,
    });
    return { ok: true, replaced };
  },
);

type HostEarningsInput = { now: Date; event: { id: string; startsAt: Date; durationMinutes: number; cancelledAt: Date | null }; hostId: string };

/**
 * An event's earnings for its host's manage screen, and where the money Meda holds for them
 * stands (issue #82). Call only after checking they host it.
 */
export const loadHostEarnings = withErrorReporting(
  ({ event, hostId }: HostEarningsInput) => ({ operation: "payouts.earnings", userId: hostId, details: { eventId: event.id } }),
  async ({ event, hostId, now }: HostEarningsInput): Promise<{ earnings: Earnings; hasPayoutAccount: boolean; payout: HostPayoutStage | null }> => {
    const db = getDb();
    const [earnings, account, recorded] = await Promise.all([eventEarnings(db, event.id), findPayoutAccount(db, hostId), findHostPayout(db, event.id)]);
    const payout = hostPayoutStage(recorded, event, earnings.owedByMedaSantim, readPayoutPolicy(), { holdUntil: bankHoldUntil(account?.replacedAt ?? null), now });
    return { earnings, hasPayoutAccount: account !== null, payout };
  },
);

/** Payouts held for an admin to look at (issue #82). Call only after checking the admin. */
export const loadPayoutsForReview = withErrorReporting({ operation: "payouts.review_list" }, (): Promise<PayoutForReview[]> => listPayoutsForReview(getDb()));

/**
 * An admin releases a payout under review (it becomes due) or stops it (the money stays for the
 * guests' refunds). Logged with the admin's name on it, and the owner is emailed. Call only after
 * checking the admin. "not-in-review" when someone else decided it first, or it doesn't exist.
 */
export const reviewHeldPayout = withErrorReporting(
  ({ payoutId, adminId }: { payoutId: string; adminId: string; release: boolean; now: Date }) => ({ operation: "payouts.review", userId: adminId, details: { payoutId } }),
  async ({ payoutId, adminId, release, now }: { payoutId: string; adminId: string; release: boolean; now: Date }): Promise<{ ok: true } | { ok: false; reason: "not-in-review" }> => {
    const decided = await getDb().transaction(async (tx) => {
      const reviewed = await reviewPayout(tx, { payoutId, adminId, release, now });
      if (!reviewed) return null;
      const row = reviewed.payout;
      await recordAdminAction(tx, {
        adminId,
        action: release ? "release_payout" : "stop_payout",
        targetKind: "event",
        targetId: row.eventId ?? row.id,
        targetLabel: row.eventId ? null : "a deleted event",
        now,
      });
      return reviewed;
    });
    if (!decided) return { ok: false, reason: "not-in-review" };
    const verb = release ? "released" : "stopped";
    const { payout, refundsOwed } = decided;
    await notifyOwner(
      {
        status: "info",
        subject: `Admin ${verb} a host payout`,
        text: `Admin ${adminId} ${verb} a host payout.`,
        facts: [
          { label: "Payout", value: payout.id },
          { label: "Event", value: payout.eventId ?? "(deleted)" },
          { label: "Amount", value: formatEtb(payout.amountSantim) },
          ...(release ? [] : [{ label: "Refunds owed", value: String(refundsOwed) }]),
        ],
        action: release ? { label: "Open payouts", path: ADMIN_ROUTES.payouts } : { label: "Open refunds", path: ADMIN_ROUTES.refunds },
      },
      { logger },
    );
    return { ok: true };
  },
);
