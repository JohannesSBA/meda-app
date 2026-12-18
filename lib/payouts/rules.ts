/**
 * Paying hosts for their paid events (issue #59). The owner chose Chapa split payments: a host
 * adds a bank account, Meda registers it with Chapa as a subaccount, and each checkout for their
 * events names that subaccount, so Chapa sends the host's share straight to their bank and Meda
 * keeps its fee. Pure: no Chapa, no database.
 */

type Env = Record<string, string | undefined>;

/** Meda's fee when MEDA_FEE_PERCENT is unset. The owner chose "Meda takes a fee"; the rate is theirs to set. */
export const DEFAULT_FEE_PERCENT = 5;

/**
 * Meda's fee in basis points (1% = 100) from MEDA_FEE_PERCENT: a percentage from 0 to 100 with
 * at most two decimals ("5", "7.5"). Anything else throws, so a typo can't silently charge hosts.
 */
export function readFeeBasisPoints(env: Env = process.env): number {
  const raw = env.MEDA_FEE_PERCENT?.trim();
  if (!raw) return DEFAULT_FEE_PERCENT * 100;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) throw new Error(`MEDA_FEE_PERCENT must be a percentage like 5 or 7.5; got "${raw}"`);
  const basisPoints = Math.round(Number(raw) * 100);
  if (basisPoints > 10_000) throw new Error(`MEDA_FEE_PERCENT can't be over 100; got "${raw}"`);
  return basisPoints;
}

/** Meda's fee on a payment, rounded to the nearest santim. */
export function feeSantim(amountSantim: number, basisPoints: number): number {
  if (!Number.isInteger(amountSantim) || amountSantim < 0) throw new RangeError(`Expected whole santim, got ${amountSantim}`);
  if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10_000) throw new RangeError(`Expected 0-10000 basis points, got ${basisPoints}`);
  return Math.round((amountSantim * basisPoints) / 10_000);
}

/** The fee for people to read: 500 → "5%", 750 → "7.5%". */
export function formatFeePercent(basisPoints: number): string {
  return `${Number((basisPoints / 100).toFixed(2))}%`;
}

/** The fee as the fraction Chapa's `split_value` takes for a percentage split (5% → 0.05). */
export function chapaSplitValue(basisPoints: number): number {
  return basisPoints / 10_000;
}

export const ACCOUNT_NAME_MAX = 100;

export type PayoutAccountInput = { bankCode: string; accountName: string; accountNumber: string };
export type PayoutAccountField = keyof PayoutAccountInput;

/**
 * Checks the bank details a host typed. Account numbers are digits only (spaces and dashes are
 * dropped), 6 to 20 long; the bank must be one Chapa listed. Returns the cleaned input, or the
 * fields that are wrong.
 */
export function parsePayoutAccount(
  raw: { bankCode: unknown; accountName: unknown; accountNumber: unknown },
  bankCodes: ReadonlySet<string>,
): { ok: true; input: PayoutAccountInput } | { ok: false; fields: PayoutAccountField[] } {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const bankCode = text(raw.bankCode);
  const accountName = text(raw.accountName).replace(/\s+/g, " ");
  const accountNumber = text(raw.accountNumber).replace(/[\s-]/g, "");
  const fields: PayoutAccountField[] = [];
  if (!bankCodes.has(bankCode)) fields.push("bankCode");
  if (accountName.length < 2 || accountName.length > ACCOUNT_NAME_MAX) fields.push("accountName");
  if (!/^\d{6,20}$/.test(accountNumber)) fields.push("accountNumber");
  return fields.length ? { ok: false, fields } : { ok: true, input: { bankCode, accountName, accountNumber } };
}

/** The last four digits, which is all Meda keeps of an account number. */
export function lastFour(accountNumber: string): string {
  return accountNumber.slice(-4);
}

/**
 * What a host has earned from an event's payments, in santim. `hostSantim` is paid minus Meda's
 * fee; `owedByMedaSantim` is the part of it that reached Meda instead of the host (paid before
 * they added a bank account), which Meda pays out by hand. Money for guests is counted apart and
 * earns nobody anything: `refundsSantim` is still owed back (or on its way, lib/payments/rules.ts
 * OPEN_REFUND_STATUSES), `refundedSantim` is already back with them.
 */
export type Earnings = {
  paidSantim: number;
  feeSantim: number;
  hostSantim: number;
  owedByMedaSantim: number;
  refundsSantim: number;
  refundedSantim: number;
};
