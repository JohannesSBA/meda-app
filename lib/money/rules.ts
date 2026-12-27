import { etbToSantim } from "@/lib/events/new-event";
import { addMonths, dayStart } from "@/lib/organizations/calendar";
import { DIRECT_PAYMENT_METHODS, type DirectPaymentMethod } from "@/lib/payments/direct-rules";
import { addisAbabaDate } from "@/lib/time";

/**
 * A partner's own money records that aren't from a booking (MED-62): what it spent, and what else it
 * earned. Meda only keeps the note. What guests paid is counted from their bookings, so pitch rental
 * isn't a kind of income here: writing it down again would count it twice.
 */

export const MONEY_CATEGORIES = {
  expense: ["salaries", "electricity", "water", "maintenance", "equipment", "cleaning", "marketing", "other"],
  income: ["equipment_rental", "tournaments", "football_events", "other"],
} as const;

export const MONEY_KINDS = ["expense", "income"] as const satisfies readonly (keyof typeof MONEY_CATEGORIES)[];
export type MoneyKind = (typeof MONEY_KINDS)[number];
export type MoneyCategory = (typeof MONEY_CATEGORIES)[MoneyKind][number];

/** Every category once, for the database's list of allowed values. */
export const ALL_MONEY_CATEGORIES: readonly [MoneyCategory, ...MoneyCategory[]] = ["other", ...MONEY_KINDS.flatMap((kind) => MONEY_CATEGORIES[kind]).filter((category) => category !== "other")];

export const MONEY_LIMITS = {
  noteMax: 200,
  /** How long after it happened something can still be written down. */
  pastDays: 730,
  maxSantim: 10_000_000_000,
} as const;

/** `day` is a calendar day, "2026-12-24". */
export type MoneyEntryInput = { kind: MoneyKind; category: MoneyCategory; amountSantim: number; method: DirectPaymentMethod; day: string; spaceId: string | null; note: string | null };

export type MoneyField = "category" | "amount" | "day" | "method" | "note";
export type MoneyValues = { category: string; amount: string; day: string; method: string; spaceId: string; note: string };
export type MoneyErrors = { [Field in MoneyField]?: true };

export function moneyKind(value: unknown): MoneyKind | null {
  return MONEY_KINDS.find((kind) => kind === value) ?? null;
}

/** What was typed, to show again when it's refused. */
export function moneyValues(formData: FormData): MoneyValues {
  const typed = (name: string) => String(formData.get(name) ?? "").trim();
  return { category: typed("category"), amount: typed("amount"), day: typed("day"), method: typed("method"), spaceId: typed("spaceId"), note: typed("note") };
}

function isAllowedDay(day: string, now: Date): boolean {
  const start = dayStart(day);
  return start !== null && day <= addisAbabaDate(now) && now.getTime() - start.getTime() <= MONEY_LIMITS.pastDays * 24 * 60 * 60 * 1000;
}

/** Reads the form for an expense or other income, or says which fields are wrong. Whether the pitch is the partner's is checked when it's saved. */
export function parseMoneyEntry(kind: MoneyKind, values: MoneyValues, now: Date): { ok: true; entry: MoneyEntryInput } | { ok: false; errors: MoneyErrors } {
  const category = MONEY_CATEGORIES[kind].find((known) => known === values.category);
  const method = DIRECT_PAYMENT_METHODS.find((known) => known === values.method);
  const typed = etbToSantim(values.amount);
  const amountSantim = typed && typed <= MONEY_LIMITS.maxSantim ? typed : null;
  const isDay = isAllowedDay(values.day, now);
  const isNote = values.note.length <= MONEY_LIMITS.noteMax;
  if (category && method && amountSantim && isDay && isNote) {
    return { ok: true, entry: { kind, category, amountSantim, method, day: values.day, spaceId: values.spaceId || null, note: values.note || null } };
  }
  return { ok: false, errors: { ...(category ? {} : { category: true }), ...(amountSantim ? {} : { amount: true }), ...(isDay ? {} : { day: true }), ...(method ? {} : { method: true }), ...(isNote ? {} : { note: true }) } };
}

export type MoneyTotals = { bookingsSantim: number; incomeSantim: number; expensesSantim: number; leftSantim: number };

/** What came in, what went out and what is left. Only what was written down: never a profit someone checked. */
export function moneyTotals(bookingsSantim: number, entries: readonly { kind: MoneyKind; amountSantim: number }[]): MoneyTotals {
  const total = (kind: MoneyKind) => entries.reduce((sum, entry) => sum + (entry.kind === kind ? entry.amountSantim : 0), 0);
  const incomeSantim = total("income");
  const expensesSantim = total("expense");
  return { bookingsSantim, incomeSantim, expensesSantim, leftSantim: bookingsSantim + incomeSantim - expensesSantim };
}

/** The days from `from` up to but not including `to`, and the moments they start in Addis Ababa. */
export type MoneyPeriod = { from: string; to: string; startsAt: Date; endsAt: Date };

export function dayPeriod(from: string, to: string): MoneyPeriod {
  const startsAt = dayStart(from);
  const endsAt = dayStart(to);
  if (!startsAt || !endsAt) throw new RangeError(`Expected days, got ${from} to ${to}`);
  return { from, to, startsAt, endsAt };
}

export function monthPeriod(month: string): MoneyPeriod {
  return dayPeriod(`${month}-01`, `${addMonths(month, 1)}-01`);
}
