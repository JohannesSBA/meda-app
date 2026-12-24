import { and, desc, eq, gte, isNull, lt, sql, sum } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { directPayments, events, moneyEntries, organizationSpaces, payments, users, type MoneyEntryRow } from "@/lib/db/schema";
import type { MoneyEntryInput } from "@/lib/money/rules";
import { lockWorkspace } from "@/lib/organizations/queries";
import { isUuid } from "@/lib/uuid";

/** What a partner spent and earned (MED-62). Only its owner reads or changes this. */

export type AddMoneyResult = { ok: true } | { ok: false; reason: "not-owner" | "no-space" };

export async function addMoneyEntry(db: Database, { ownerId, entry, now }: { ownerId: string; entry: MoneyEntryInput; now: Date }): Promise<AddMoneyResult> {
  return db.transaction(async (tx) => {
    const workspace = await lockWorkspace(tx, ownerId);
    if (workspace?.role !== "owner") return { ok: false, reason: "not-owner" };
    const { organizationId } = workspace;
    if (entry.spaceId !== null) {
      const own = isUuid(entry.spaceId) && (await tx.$count(organizationSpaces, and(eq(organizationSpaces.id, entry.spaceId), eq(organizationSpaces.organizationId, organizationId))));
      if (!own) return { ok: false, reason: "no-space" };
    }
    await tx.insert(moneyEntries).values({ ...entry, organizationId, recordedBy: ownerId, createdAt: now });
    return { ok: true };
  });
}

export type RemoveMoneyResult = { ok: true } | { ok: false; reason: "not-owner" | "already-removed" };

/** Takes an entry out of every total. Its row stays, with who removed it. */
export async function removeMoneyEntry(db: Database, { ownerId, entryId, now }: { ownerId: string; entryId: string; now: Date }): Promise<RemoveMoneyResult> {
  return db.transaction(async (tx) => {
    const workspace = await lockWorkspace(tx, ownerId);
    if (workspace?.role !== "owner") return { ok: false, reason: "not-owner" };
    if (!isUuid(entryId)) return { ok: false, reason: "already-removed" };
    const removed = await tx
      .update(moneyEntries)
      .set({ removedAt: now, removedBy: ownerId })
      .where(and(eq(moneyEntries.id, entryId), eq(moneyEntries.organizationId, workspace.organizationId), isNull(moneyEntries.removedAt)))
      .returning({ id: moneyEntries.id });
    return removed.length > 0 ? { ok: true } : { ok: false, reason: "already-removed" };
  });
}

/** The days from `from` up to but not including `to`, and the moments they start. */
export type MoneyPeriod = { from: string; to: string; startsAt: Date; endsAt: Date };
type PeriodRequest = { organizationId: string; period: MoneyPeriod };

export type MoneyEntry = Pick<MoneyEntryRow, "id" | "kind" | "category" | "amountSantim" | "method" | "day" | "note"> & { spaceName: string | null; recordedBy: string | null };

/** Newest day first. */
export async function listMoneyEntries(db: Database, { organizationId, period }: PeriodRequest): Promise<MoneyEntry[]> {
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
    .where(and(eq(moneyEntries.organizationId, organizationId), isNull(moneyEntries.removedAt), gte(moneyEntries.day, period.from), lt(moneyEntries.day, period.to)))
    .orderBy(desc(moneyEntries.day), desc(moneyEntries.createdAt), moneyEntries.id);
}

/**
 * What guests paid in the period, by when it was paid and not by when they play: recorded by the
 * team, or through Chapa less Meda's fee. Undone and refunded payments don't count.
 */
export async function bookingIncomeSantim(db: Database, { organizationId, period }: PeriodRequest): Promise<number> {
  const [[direct], [online]] = await Promise.all([
    db
      .select({ santim: sum(directPayments.amountSantim) })
      .from(directPayments)
      .innerJoin(events, eq(events.id, directPayments.eventId))
      .where(and(eq(events.organizationId, organizationId), isNull(directPayments.undoneAt), gte(directPayments.createdAt, period.startsAt), lt(directPayments.createdAt, period.endsAt))),
    db
      .select({ santim: sql<string | null>`sum(${payments.amountSantim}::bigint - ${payments.medaFeeSantim})` })
      .from(payments)
      .innerJoin(events, eq(events.id, payments.eventId))
      .where(and(eq(events.organizationId, organizationId), eq(payments.status, "paid"), gte(payments.verifiedAt, period.startsAt), lt(payments.verifiedAt, period.endsAt))),
  ]);
  return Number(direct.santim ?? 0) + Number(online.santim ?? 0);
}
