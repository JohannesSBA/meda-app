import { and, desc, eq, gte, isNull, lt, sql, sum } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { directPayments, events, moneyEntries, organizationSpaces, payments, users, type MoneyEntryRow } from "@/lib/db/schema";
import type { MoneyEntryInput, MoneyPeriod } from "@/lib/money/rules";
import { isUuid } from "@/lib/uuid";

/** What a partner spent and earned (MED-62). Its owner, managers and accountant change this; who sees the totals is `seeReports` (MED-64). */

/** Whether a pitch belongs to the partner. */
export async function ownsSpace(db: Database, { organizationId, spaceId }: { organizationId: string; spaceId: string }): Promise<boolean> {
  return isUuid(spaceId) && (await db.$count(organizationSpaces, and(eq(organizationSpaces.id, spaceId), eq(organizationSpaces.organizationId, organizationId)))) > 0;
}

type EntryInsert = { organizationId: string; entry: MoneyEntryInput; recordedBy: string; now: Date };

export async function insertMoneyEntry(db: Database, { organizationId, entry, recordedBy, now }: EntryInsert): Promise<void> {
  await db.insert(moneyEntries).values({ ...entry, organizationId, recordedBy, createdAt: now });
}

type EntryRemoval = { organizationId: string; entryId: string; removedBy: string; now: Date };

/** Takes an entry out of every total. Its row stays, with who removed it. False when there was nothing left to remove. */
export async function markMoneyEntryRemoved(db: Database, { organizationId, entryId, removedBy, now }: EntryRemoval): Promise<boolean> {
  if (!isUuid(entryId)) return false;
  const removed = await db
    .update(moneyEntries)
    .set({ removedAt: now, removedBy })
    .where(and(eq(moneyEntries.id, entryId), eq(moneyEntries.organizationId, organizationId), isNull(moneyEntries.removedAt)))
    .returning({ id: moneyEntries.id });
  return removed.length > 0;
}

/** `spaceId` keeps only what is for one pitch, which leaves out what is for the whole venue. */
type PeriodRequest = { organizationId: string; period: MoneyPeriod; spaceId?: string | null };

export type MoneyEntry = Pick<MoneyEntryRow, "id" | "kind" | "category" | "amountSantim" | "method" | "day" | "note"> & { spaceName: string | null; recordedBy: string | null };

/** Newest day first. */
export async function listMoneyEntries(db: Database, { organizationId, period, spaceId }: PeriodRequest): Promise<MoneyEntry[]> {
  return db
    .select({
      id: moneyEntries.id,
      kind: moneyEntries.kind,
      category: moneyEntries.category,
      amountSantim: moneyEntries.amountSantim,
      method: moneyEntries.method,
      day: moneyEntries.day,
      note: moneyEntries.note,
      spaceName: organizationSpaces.name,
      recordedBy: users.name,
    })
    .from(moneyEntries)
    .leftJoin(organizationSpaces, eq(organizationSpaces.id, moneyEntries.spaceId))
    .leftJoin(users, eq(users.id, moneyEntries.recordedBy))
    .where(and(eq(moneyEntries.organizationId, organizationId), isNull(moneyEntries.removedAt), gte(moneyEntries.day, period.from), lt(moneyEntries.day, period.to), spaceId ? eq(moneyEntries.spaceId, spaceId) : undefined))
    .orderBy(desc(moneyEntries.day), desc(moneyEntries.createdAt), moneyEntries.id);
}

/**
 * What guests paid in the period, by when it was paid and not by when they play: recorded by the
 * team, or through Chapa less Meda's fee. Undone and refunded payments don't count.
 */
export async function bookingIncomeSantim(db: Database, { organizationId, period, spaceId }: PeriodRequest): Promise<number> {
  const theirs = and(eq(events.organizationId, organizationId), spaceId ? eq(events.spaceId, spaceId) : undefined);
  const [[direct], [online]] = await Promise.all([
    db
      .select({ santim: sum(directPayments.amountSantim) })
      .from(directPayments)
      .innerJoin(events, eq(events.id, directPayments.eventId))
      .where(and(theirs, isNull(directPayments.undoneAt), gte(directPayments.createdAt, period.startsAt), lt(directPayments.createdAt, period.endsAt))),
    db
      .select({ santim: sql<string | null>`sum(${payments.amountSantim}::bigint - ${payments.medaFeeSantim})` })
      .from(payments)
      .innerJoin(events, eq(events.id, payments.eventId))
      .where(and(theirs, eq(payments.status, "paid"), gte(payments.verifiedAt, period.startsAt), lt(payments.verifiedAt, period.endsAt))),
  ]);
  return Number(direct.santim ?? 0) + Number(online.santim ?? 0);
}
