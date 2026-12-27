import { toCsv } from "@/lib/csv";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { santimToEtb } from "@/lib/events/new-event";
import type { Locale } from "@/lib/i18n/locales";
import type { ReportFilter } from "@/lib/partner-reports/filter";
import type { ReportPayment } from "@/lib/partner-reports/queries";
import type { ReportBooking, ReportGuest, Use } from "@/lib/partner-reports/rules";
import type { PartnerReport } from "@/lib/partner-reports/service";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";
import { formatPhone } from "@/lib/people/phone";
import { slotName } from "@/lib/pitch-booking-copy";
import { addisAbabaDate, addisAbabaTime } from "@/lib/time";

/** The report's tables as spreadsheets (MED-63). Pure. */

const etb = (santim: number) => Number(santimToEtb(santim));
/** With spaces, so a spreadsheet doesn't read it as a number and drop the first 0. */
const phone = (number: string | null) => (number ? formatPhone(number) : "");
const percent = (part: number | null) => (part === null ? "" : Math.round(part * 1000) / 10);

export function summaryCsv(report: PartnerReport, { filter, pitchName, locale }: { filter: ReportFilter; pitchName: string | null; locale: Locale }): string {
  const copy = PARTNER_REPORTS_COPY[locale];
  const { columns, money, bookings, use } = copy;
  const { figures } = report;
  const used = (part: Use | undefined) => percent(part && part.openMinutes > 0 ? part.bookedMinutes / part.openMinutes : null);
  return toCsv([
    [columns.figure, columns.value],
    [columns.period, `${filter.from} – ${filter.to}`],
    [columns.pitch, pitchName ?? columns.allPitches],
    [columns.etb(money.booked), etb(figures.bookedSantim)],
    [columns.etb(money.paid), etb(report.money.bookingsSantim)],
    [columns.etb(money.owed), etb(figures.owedSantim)],
    [columns.etb(money.income), etb(report.money.incomeSantim)],
    [columns.etb(money.expenses), etb(report.money.expensesSantim)],
    [columns.etb(money.left), etb(report.money.leftSantim)],
    ...report.byPitch.map(({ name, santim }) => [columns.etb(`${copy.pitches.title}: ${name ?? copy.pitches.none}`), etb(santim)]),
    [bookings.total, figures.total],
    [columns.on, figures.confirmed],
    [bookings.cancelled, figures.cancelled],
    [columns.share(bookings.cancelled), percent(figures.cancelledShare)],
    [columns.etb(bookings.average), figures.averageSantim === null ? "" : etb(figures.averageSantim)],
    [bookings.newGuests, figures.newGuests],
    [bookings.returning, figures.returningGuests],
    [columns.share(bookings.returning), percent(figures.returningShare)],
    ...(["all", "peak", "quiet"] as const).map((part) => [columns.share(`${use.title}: ${use[part]}`), used(report.use?.[part])]),
  ]);
}

type Row = readonly (string | number)[];

export function bookingsCsv(bookings: readonly ReportBooking[], locale: Locale): string {
  const { columns } = PARTNER_REPORTS_COPY[locale];
  const rows = bookings.map((booking): Row => [
    addisAbabaDate(booking.startsAt),
    addisAbabaTime(booking.startsAt),
    booking.durationMinutes,
    slotName(booking, locale),
    booking.spaceName ?? "",
    booking.guestName ?? "",
    phone(booking.phone),
    booking.spots,
    booking.isOn ? columns.on : columns.cancelled,
    etb(booking.priceSantim),
    etb(booking.paidSantim),
    etb(booking.owedSantim),
  ]);
  return toCsv([[columns.date, columns.start, columns.minutes, columns.what, columns.pitch, columns.guest, columns.phone, columns.spots, columns.status, columns.price, columns.paid, columns.owed], ...rows]);
}

export function paymentsCsv(payments: readonly ReportPayment[], locale: Locale): string {
  const { columns } = PARTNER_REPORTS_COPY[locale];
  const { methods } = DIRECT_PAYMENT_COPY[locale];
  const rows = payments.map((payment): Row => [
    addisAbabaDate(payment.paidAt),
    payment.guestName ?? "",
    slotName(payment, locale),
    payment.spaceName ?? "",
    addisAbabaDate(payment.playedAt),
    payment.method === "online" ? columns.online : methods[payment.method],
    etb(payment.amountSantim),
    etb(payment.feeSantim),
  ]);
  return toCsv([[columns.paidOn, columns.guest, columns.what, columns.pitch, columns.playedOn, columns.method, columns.amount, columns.fee], ...rows]);
}

export function guestsCsv(guests: readonly ReportGuest[], locale: Locale): string {
  const { columns } = PARTNER_REPORTS_COPY[locale];
  const rows = guests.map((guest): Row => [
    guest.guestName ?? "",
    phone(guest.phone),
    guest.isNew ? columns.yes : columns.no,
    guest.bookings,
    guest.cancelled,
    etb(guest.bookedSantim),
    etb(guest.paidSantim),
    etb(guest.owedSantim),
  ]);
  return toCsv([[columns.guest, columns.phone, columns.isNew, columns.bookings, columns.cancelledBookings, columns.booked, columns.paid, columns.owed], ...rows]);
}
