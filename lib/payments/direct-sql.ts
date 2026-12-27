import { sql } from "drizzle-orm";
import { bookings, directPayments, events, payments } from "@/lib/db/schema";
import type { RecordedPayment } from "@/lib/payments/direct-rules";

/** What is paid for a booking, for queries that read `bookings`. */

/** What the partner recorded for the booking and didn't undo. Needs `bookings` in the query. */
export const paidDirectlySantimSql = sql<number>`coalesce((select sum(d.amount_santim) from ${directPayments} as d where d.booking_id = ${bookings}.id and d.undone_at is null), 0)`.mapWith(Number);

/** Whether a payment through Chapa counts for the booking. Needs `bookings` in the query. */
export const paidOnlineSql = sql<boolean>`exists (select 1 from ${payments} as p where p.booking_id = ${bookings}.id and p.status = 'paid')`;

/** Whether the booking is paid for: through Chapa, or in full to the partner. Needs `bookings` and `events` in the query. */
export const bookingPaidSql = sql<boolean>`(${paidOnlineSql} or (${events.priceSantim} > 0 and ${paidDirectlySantimSql} >= ${events.priceSantim}::bigint * ${bookings.spots}))`;

/** The booking's payments that aren't undone, oldest first. Needs `bookings` in the query. */
export const recordedPaymentsSql = sql<RecordedPayment[]>`coalesce((
  select json_agg(json_build_object('id', d.id, 'amountSantim', d.amount_santim, 'method', d.method, 'paidAt', d.created_at) order by d.created_at, d.id)
  from ${directPayments} as d where d.booking_id = ${bookings}.id and d.undone_at is null
), '[]'::json)`;

/** What is paid for the booking in all, through Chapa or to the partner, and not given back. Needs `bookings` in the query. */
export const bookingPaidSantimSql = sql<number>`(
  coalesce((select sum(p.amount_santim) from ${payments} as p where p.booking_id = ${bookings}.id and p.status = 'paid'), 0) + ${paidDirectlySantimSql}
)`.mapWith(Number);
