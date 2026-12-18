import "server-only";
import { getDb } from "@/lib/db/client";
import { reportError, withErrorReporting } from "@/lib/errors";
import { ChapaError, createChapaGateway, readChapaConfig, type ChapaBank, type PayoutGateway } from "@/lib/payments/chapa";
import { eventEarnings, findPayoutAccount, savePayoutAccount } from "@/lib/payouts/queries";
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
    const chapa = gateway();
    if (!chapa) return { paymentsOn: false };
    const [account, banks] = await Promise.all([findPayoutAccount(getDb(), userId), banksOrNull(chapa, userId)]);
    return { paymentsOn: true, account, banks, feeBasisPoints: readFeeBasisPoints() };
  },
);

export type AddPayoutAccountResult =
  | { ok: true }
  | { ok: false; reason: "invalid"; fields: PayoutAccountField[] }
  | { ok: false; reason: "payments-off" | "banks-unavailable" | "chapa-refused" };

/**
 * Registers the host's bank account with Chapa as a subaccount and saves it, replacing any
 * earlier one. Only the account number's last four digits are kept. A refusal from Chapa (a
 * wrong account number, say) is reported and returned, so the host can correct it.
 */
export const addPayoutAccount = withErrorReporting(
  ({ host }: { host: { id: string; name: string }; raw: Record<string, unknown>; now: Date }) => ({ operation: "payouts.add_account", userId: host.id }),
  async ({ host, raw, now }: { host: { id: string; name: string }; raw: { bankCode: unknown; accountName: unknown; accountNumber: unknown }; now: Date }): Promise<AddPayoutAccountResult> => {
    const chapa = gateway();
    if (!chapa) return { ok: false, reason: "payments-off" };
    const banks = await banksOrNull(chapa, host.id);
    if (!banks) return { ok: false, reason: "banks-unavailable" };
    const parsed = parsePayoutAccount(raw, new Set(banks.map((bank) => bank.code)));
    if (!parsed.ok) return { ok: false, reason: "invalid", fields: parsed.fields };
    const { bankCode, accountName, accountNumber } = parsed.input;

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
    await savePayoutAccount(getDb(), {
      userId: host.id,
      chapaSubaccountId: subaccountId,
      bankCode,
      bankName,
      accountName,
      accountLast4: lastFour(accountNumber),
      now,
    });
    return { ok: true };
  },
);

/** An event's earnings for its host's manage screen. Call only after checking they host it. */
export const loadHostEarnings = withErrorReporting(
  ({ eventId, hostId }: { eventId: string; hostId: string }) => ({ operation: "payouts.earnings", userId: hostId, details: { eventId } }),
  async ({ eventId, hostId }: { eventId: string; hostId: string }): Promise<{ earnings: Earnings; hasPayoutAccount: boolean; feeBasisPoints: number }> => {
    const db = getDb();
    const [earnings, account] = await Promise.all([eventEarnings(db, eventId), findPayoutAccount(db, hostId)]);
    return { earnings, hasPayoutAccount: account !== null, feeBasisPoints: readFeeBasisPoints() };
  },
);
