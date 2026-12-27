import { and, asc, eq, gte, isNotNull, isNull, lt, min, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, organizationSpaces, payments, users } from "@/lib/db/schema";
import type { MoneyPeriod } from "@/lib/money/rules";
import { everBookedSql, guestIdSql } from "@/lib/organizations/guest-queries";
import type { ReportBooking, ReportEvent } from "@/lib/partner-reports/rules";
import { dueToPartnerSantim, type DirectPaymentMethod } from "@/lib/payments/direct-rules";
import { bookingPaidSantimSql, paidDirectlySantimSql } from "@/lib/payments/direct-sql";
import { guestNameSql } from "@/lib/people/queries";

/** What a partner's report is made of (MED-63). Every query is limited to one partner. */

export type ReportRequest = { organizationId: string; period: MoneyPeriod; spaceId: string | null };

const playedIn = ({ organizationId, period, spaceId }: ReportRequest) =>
  and(eq(events.organizationId, organizationId), gte(events.startsAt, period.startsAt), lt(events.startsAt, period.endsAt), spaceId ? eq(events.spaceId, spaceId) : undefined);

/** Bookings of games in the period, soonest first, cancelled ones too. */
export async function listReportBookings(db: Database, { now, ...request }: ReportRequest & { now: Date }): Promise<ReportBooking[]> {
  const rows = await db
    .select({
      id: bookings.id,
      eventId: events.id,
      guestId: guestIdSql,
      contactId: bookings.contactId,
      guestName: guestNameSql,
      phone: organizationContacts.phone,
      title: events.title,
      isRental: events.isRental,
      startsAt: events.startsAt,
      durationMinutes: events.durationMinutes,
      spaceId: events.spaceId,
      spaceName: organizationSpaces.name,
      spots: bookings.spots,
      status: bookings.status,
      cancelledAt: events.cancelledAt,
      event: { organizationId: events.organizationId, payment: events.payment, priceSantim: events.priceSantim },
      paidSantim: bookingPaidSantimSql,
      paidDirectlySantim: paidDirectlySantimSql,
    })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .leftJoin(organizationSpaces, eq(organizationSpaces.id, events.spaceId))
    .leftJoin(users, eq(users.id, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .where(and(playedIn(request), everBookedSql(now), ne(bookings.status, "pending")))
    .orderBy(asc(events.startsAt), asc(bookings.createdAt), bookings.id);
  return rows.map(({ contactId, status, cancelledAt, event, paidDirectlySantim, ...row }) => {
    const isOn = status === "confirmed" && cancelledAt === null;
    const owedSantim = isOn ? Math.max(0, dueToPartnerSantim(event, { contactId, spots: row.spots }) - paidDirectlySantim) : 0;
    return { ...row, isOn, priceSantim: event.priceSantim * row.spots, owedSantim };
  });
}

/** When each guest who comes in the period first had a booking with the partner, on any pitch. */
export async function listFirstVisits(db: Database, { organizationId, period }: Pick<ReportRequest, "organizationId" | "period">): Promise<Map<string, Date>> {
  const rows = await db
    .select({ guestId: guestIdSql, first: min(events.startsAt) })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(and(eq(events.organizationId, organizationId), eq(bookings.status, "confirmed"), isNull(events.cancelledAt), lt(events.startsAt, period.endsAt)))
    .groupBy(guestIdSql)
    .having(sql`max(${events.startsAt}) >= ${period.startsAt.toISOString()}::timestamptz`);
  return new Map(rows.flatMap(({ guestId, first }) => (guestId && first ? [[guestId, first] as const] : [])));
}

/** Everything that went ahead in the period, also what began the evening before. */
export async function listReportEvents(db: Database, { organizationId, period, spaceId }: ReportRequest): Promise<ReportEvent[]> {
  return db
    .select({ spaceId: events.spaceId, startsAt: events.startsAt, durationMinutes: events.durationMinutes })
    .from(events)
    .where(
      and(
        eq(events.organizationId, organizationId),
        isNull(events.cancelledAt),
        lt(events.startsAt, period.endsAt),
        sql`${events.startsAt} + make_interval(mins => ${events.durationMinutes}) > ${period.startsAt.toISOString()}::timestamptz`,
        spaceId ? eq(events.spaceId, spaceId) : undefined,
      ),
    );
}

export type ReportPayment = { paidAt: Date; guestName: string | null; title: string; isRental: boolean; spaceName: string | null; playedAt: Date; method: DirectPaymentMethod | "online"; amountSantim: number; feeSantim: number };

/** Every payment that counts in the period, by when it was paid: the same ones as `bookingIncomeSantim`. */
export async function listReportPayments(db: Database, { organizationId, period, spaceId }: ReportRequest): Promise<ReportPayment[]> {
  const theirs = and(eq(events.organizationId, organizationId), spaceId ? eq(events.spaceId, spaceId) : undefined);
  const about = { guestName: guestNameSql, title: events.title, isRental: events.isRental, spaceName: organizationSpaces.name, playedAt: events.startsAt };
  const [direct, online] = await Promise.all([
    db
      .select({ ...about, paidAt: directPayments.createdAt, method: directPayments.method, amountSantim: directPayments.amountSantim })
      .from(directPayments)
      .innerJoin(events, eq(events.id, directPayments.eventId))
      .leftJoin(organizationSpaces, eq(organizationSpaces.id, events.spaceId))
      .leftJoin(bookings, eq(bookings.id, directPayments.bookingId))
      .leftJoin(users, eq(users.id, bookings.userId))
      .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
      .where(and(theirs, isNull(directPayments.undoneAt), gte(directPayments.createdAt, period.startsAt), lt(directPayments.createdAt, period.endsAt))),
    db
      .select({ ...about, paidAt: payments.verifiedAt, amountSantim: payments.amountSantim, feeSantim: payments.medaFeeSantim })
      .from(payments)
      .innerJoin(events, eq(events.id, payments.eventId))
      .leftJoin(organizationSpaces, eq(organizationSpaces.id, events.spaceId))
      .leftJoin(bookings, eq(bookings.id, payments.bookingId))
      .leftJoin(users, eq(users.id, bookings.userId))
      .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
      .where(and(theirs, eq(payments.status, "paid"), isNotNull(payments.verifiedAt), gte(payments.verifiedAt, period.startsAt), lt(payments.verifiedAt, period.endsAt))),
  ]);
  return [
    ...direct.map((payment) => ({ ...payment, feeSantim: 0 })),
    ...online.flatMap(({ paidAt, ...payment }) => (paidAt ? [{ ...payment, paidAt, method: "online" as const }] : [])),
  ].sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
}
