import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { liveBookingSql } from "@/lib/bookings/queries";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, eventNotes, eventReports, events, eventSeries, galleryPictures, payments, type EventRow, type EventSeriesRow } from "@/lib/db/schema";
import { cancelLockedEvent, checkEdit } from "@/lib/events/manage";
import { decideEventCancel } from "@/lib/events/manage-rules";
import { NEW_EVENT_LIMITS, type NewEventField, type NewEventInput } from "@/lib/events/new-event";
import { onlinePriceSantim } from "@/lib/events/payment";
import { hasStarted } from "@/lib/events/rules";
import type { EventVisibility } from "@/lib/events/visibility";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { formatDay } from "@/lib/format";
import { checkHostCanSell } from "@/lib/hosts/check";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { notify } from "@/lib/notifications/queries";
import { addDays } from "@/lib/organizations/calendar";
import { lockWorkspace, type LockedWorkspace } from "@/lib/organizations/queries";
import { may } from "@/lib/organizations/rules";
import { checkSpaceFree } from "@/lib/organizations/spaces";
import { reviewEventEdits, reviewNewEvents, type ReviewedEdit } from "@/lib/review/check";
import type { ReviewFlag } from "@/lib/review/rules";
import { SERIES_COPY } from "@/lib/series-copy";
import { insertSeries, insertSeriesDates, listLeftOverDates, seriesDetails, seriesStart } from "@/lib/series/queries";
import { isLeftOver, isSamePattern, patternFrom, seriesDates, type LaterRefusal, type SeriesPattern } from "@/lib/series/rules";
import { addisAbabaDate } from "@/lib/time";
import { isUuid } from "@/lib/uuid";

/**
 * Changing or cancelling a date of a series and every later one together (MED-54), in one transaction.
 * Locks go partner, series, then the dates in id order, so two changes to a series take turns.
 */

type SeriesDate = EventRow & { seriesDate: string };
type LaterDates = { workspace: LockedWorkspace; series: EventSeriesRow; current: SeriesDate; /** `current` and every later date, soonest first, cancelled and started ones too. */ dates: SeriesDate[] };

async function lockLaterDates(tx: Database, { eventId, hostId, now }: { eventId: string; hostId: string; now: Date }): Promise<{ ok: false; reason: LaterRefusal } | ({ ok: true } & LaterDates)> {
  if (!hostId) throw new Error("lockLaterDates needs the id of who is changing them");
  const workspace = await lockWorkspace(tx, hostId);
  if (!workspace || !may(workspace, "runEvents") || !isUuid(eventId)) return { ok: false, reason: "not-host" };
  const [event] = await tx.select().from(events).where(and(eq(events.id, eventId), eq(events.organizationId, workspace.organizationId)));
  if (!event?.seriesId || !event.seriesDate) return { ok: false, reason: "not-host" };
  const [series] = await tx.select().from(eventSeries).where(eq(eventSeries.id, event.seriesId)).for("update");
  if (!series || isLeftOver(series, event.seriesDate)) return { ok: false, reason: "left-over" };
  const rows = await tx
    .select()
    .from(events)
    .where(and(eq(events.seriesId, series.id), gte(events.seriesDate, event.seriesDate), series.endsOn ? lte(events.seriesDate, series.endsOn) : undefined))
    .orderBy(asc(events.id))
    .for("update");
  const dates = rows.map((row) => ({ ...row, seriesDate: row.seriesDate as string })).toSorted((a, b) => a.seriesDate.localeCompare(b.seriesDate));
  const current = dates.find((date) => date.id === eventId);
  // Another change gave this date to a new series while we waited.
  if (!current) return { ok: false, reason: "left-over" };
  const decision = decideEventCancel(current, now);
  return decision.ok ? { ok: true, workspace, series, current, dates } : decision;
}

const isUpcoming = (date: SeriesDate, now: Date) => !date.cancelledAt && !hasStarted(date, now);

/** Ends the series before `date`, or removes it when nothing of it is left. */
async function endBefore(tx: Database, { series, date }: { series: EventSeriesRow; date: string }): Promise<void> {
  const [left] = await tx.select({ id: events.id }).from(events).where(eq(events.seriesId, series.id)).limit(1);
  if (left) await tx.update(eventSeries).set({ endsOn: addDays(date, -1), maxDates: null }).where(eq(eventSeries.id, series.id));
  else await tx.delete(eventSeries).where(eq(eventSeries.id, series.id));
}

/** Which of `dates` someone holds spots at. */
async function bookedAmong(tx: Database, { dates, now }: { dates: SeriesDate[]; now: Date }): Promise<Set<string>> {
  if (dates.length === 0) return new Set();
  const rows = await tx
    .selectDistinct({ id: bookings.eventId })
    .from(bookings)
    .where(and(inArray(bookings.eventId, dates.map((date) => date.id)), liveBookingSql("bookings", now)));
  return new Set(rows.map(({ id }) => id));
}

/**
 * Removes unbooked dates a series no longer has. One that only had a booking or
 * payment in the past, a picture, a note or a report is cancelled instead, so its history stays.
 */
async function clearDates(tx: Database, { dates, now }: { dates: SeriesDate[]; now: Date }): Promise<void> {
  if (dates.length === 0) return;
  const ids = dates.map((date) => date.id);
  const withHistory = new Set<string | null>();
  for (const table of [bookings, payments, directPayments, galleryPictures, eventNotes, eventReports]) {
    for (const { id } of await tx.selectDistinct({ id: table.eventId }).from(table).where(inArray(table.eventId, ids))) withHistory.add(id);
  }
  const empty = ids.filter((id) => !withHistory.has(id));
  if (empty.length > 0) await tx.delete(events).where(inArray(events.id, empty));
  for (const date of dates) {
    if (withHistory.has(date.id)) await cancelLockedEvent(tx, date, now);
  }
}

/** One guest, and the dates they booked that changed, soonest first. */
export type GuestDates = { userId: string; eventId: string; startsAt: [Date, ...Date[]] };

function addGuestDate(guests: Map<string, GuestDates>, userId: string, event: { id: string; startsAt: Date }): void {
  const guest = guests.get(userId);
  if (guest) guest.startsAt.push(event.startsAt);
  else guests.set(userId, { userId, eventId: event.id, startsAt: [event.startsAt] });
}

export type ChangeLaterResult =
  | { ok: false; reason: LaterRefusal }
  /** No day fits before the series ends. */
  | { ok: false; reason: "no-dates" }
  | { ok: false; errors: Partial<Record<NewEventField, string>> }
  | { ok: true; seriesId: string; /** The series before, when it kept dates that don't fit the new days. */ leftOverIn: string | null; guests: GuestDates[]; inReview: ReviewFlag[] };

/**
 * Saves `input` over a date and every later one, except dates changed on their own. The day in `input` is only
 * for the date itself; the others keep theirs. With `repeats`, the days change too: the series ends before this
 * date and a new one starts from it, taking over the dates that still fit. Dates that don't fit are removed,
 * except booked ones and ones changed on their own: those stay for the partner to move or cancel.
 * All or nothing, and each guest is notified once.
 */
export async function changeLaterDates(
  db: Database,
  { eventId, hostId, input, visibility, repeats, now, locale = DEFAULT_LOCALE }: { eventId: string; hostId: string; input: NewEventInput; visibility?: EventVisibility; /** From this date on; left as it is when missing. */ repeats?: SeriesPattern; now: Date; locale?: Locale },
): Promise<ChangeLaterResult> {
  return db.transaction(async (tx) => {
    const locked = await lockLaterDates(tx, { eventId, hostId, now });
    if (!locked.ok) return locked;
    const { workspace, series, current, dates } = locked;
    const payment = input.payment ?? current.payment;
    const spaceId = input.spaceId === undefined ? current.spaceId : input.spaceId;
    const details = seriesDetails({ ...input, payment, spaceId }, visibility ?? current.visibility);
    const startOf = (date: string) => seriesStart(details, date);

    const rest = patternFrom(series, current.seriesDate);
    const next = repeats && { ...repeats, startsOn: current.seriesDate };
    const pattern = next && !isSamePattern(rest, next) ? next : null;
    const fitting = new Set(pattern ? seriesDates(pattern, addisAbabaDate(now)) : dates.map((date) => date.seriesDate));
    if (pattern) {
      if (fitting.size === 0) return { ok: false, reason: "no-dates" };
      if (workspace.pausedAt) return { ok: false, reason: "paused" };
      if (!(await readFeatureFlag(tx, "recurring_events"))) return { ok: false, reason: "feature-disabled" };
    }
    // The dates it already has were hosted by whoever owned the partner then; new ones need an owner now.
    if (pattern && !workspace.ownerId) return { ok: false, reason: "no-owner" };
    const sellerId = workspace.ownerId ?? current.organizerId ?? hostId;

    const staying = dates.filter((date) => fitting.has(date.seriesDate));
    const changing = staying.filter((date) => isUpcoming(date, now) && (date.id === current.id || !date.seriesEditedAt));
    const unfit = dates.filter((date) => !fitting.has(date.seriesDate) && isUpcoming(date, now) && !date.seriesEditedAt);
    const booked = await bookedAmong(tx, { dates: unfit, now });
    // Booked ones stay on sale, so they keep counting against the seller's caps.
    const leaving = unfit.filter((date) => !booked.has(date.id));
    const existing = new Set(dates.map((date) => date.seriesDate));
    const earliest = now.getTime() + NEW_EVENT_LIMITS.earliestStartMinutes * 60_000;
    const added = [...fitting].filter((date) => !existing.has(date) && startOf(date).getTime() >= earliest);

    const guests = new Map<string, GuestDates>();
    const edits: (ReviewedEdit & { current: SeriesDate })[] = [];
    for (const date of changing) {
      const edit = { ...input, payment, spaceId, startsAt: date.id === current.id ? input.startsAt : startOf(date.seriesDate) };
      const { decision, guestIds } = await checkEdit(tx, { current: date, input: edit, now, locale });
      if (!decision.ok) {
        if ("reason" in decision) return decision;
        // The form has no day to change here, so a start that has passed is about the time.
        const { date: tooSoon, ...errors } = decision.errors;
        const all = tooSoon ? { ...errors, time: tooSoon } : errors;
        if (date.id === current.id) return { ok: false, errors: all };
        const onDate = (message: string) => SERIES_COPY[locale].change.onDate(formatDay(date.seriesDate, locale), message);
        return { ok: false, errors: Object.fromEntries(Object.entries(all).map(([field, message]) => [field, onDate(message)])) };
      }
      edits.push({ current: date, input: edit });
      for (const userId of guestIds) addGuestDate(guests, userId, { id: date.id, startsAt: edit.startsAt });
    }

    // Dates this change moves or takes away make room; every other event on the pitch is in the way.
    const exceptEventIds = [...changing, ...leaving].map((date) => date.id);
    const priceSantim = onlinePriceSantim({ ...input, payment });
    if (added.length > 0 || changing.some((date) => input.capacity > date.capacity || priceSantim > onlinePriceSantim(date))) {
      const errors = await checkHostCanSell(tx, { hostId: sellerId, actorId: hostId, input: { capacity: input.capacity, priceSantim }, dates: changing.length + added.length, exceptEventIds, now, locale });
      if (errors) return { ok: false, errors };
    }

    const slots = [...edits.map((edit) => edit.input), ...added.map((date) => ({ ...input, startsAt: startOf(date) }))];
    const taken = await checkSpaceFree(tx, { organizationId: workspace.organizationId, spaceId, slots, exceptEventIds, locale });
    if (taken) return { ok: false, errors: taken };

    const kept = pattern
      ? await insertSeries(tx, { ...details, ...pattern, organizationId: workspace.organizationId })
      : { ...series, ...details };
    if (pattern) {
      if (staying.length > 0) await tx.update(events).set({ seriesId: kept.id }).where(inArray(events.id, staying.map((date) => date.id)));
      await clearDates(tx, { dates: leaving, now });
      await endBefore(tx, { series, date: current.seriesDate });
    } else {
      await tx.update(eventSeries).set(details).where(eq(eventSeries.id, series.id));
    }
    for (const { current: date, input: edit } of edits) {
      // This one may have been moved to another day before, and then it still is.
      const isMoved = addisAbabaDate(edit.startsAt) !== date.seriesDate;
      await tx.update(events).set({ ...edit, visibility: details.visibility, seriesEditedAt: isMoved ? (date.seriesEditedAt ?? now) : null }).where(eq(events.id, date.id));
    }
    const addedIds = await insertSeriesDates(tx, { series: kept, dates: added, organizerId: sellerId });

    const flags = [...(await reviewEventEdits(tx, { edits, hostId: sellerId, now })), ...(addedIds.length > 0 ? await reviewNewEvents(tx, { eventIds: addedIds, hostId: sellerId, priceSantim, now }) : [])];
    for (const { userId, eventId: first } of guests.values()) await notify(tx, { userId, kind: "event_changed", eventId: first });
    const leftOver = pattern ? await listLeftOverDates(tx, { organizationId: workspace.organizationId, seriesId: series.id, now }) : [];
    return { ok: true, seriesId: kept.id, leftOverIn: leftOver.length > 0 ? series.id : null, guests: [...guests.values()], inReview: [...new Set(flags)] };
  });
}

export type CancelLaterResult =
  | { ok: false; reason: LaterRefusal }
  | { ok: true; guests: (GuestDates & { paid: boolean })[]; refundDue: string[] };

/** Cancels a date and every later one, dates changed on their own too, and ends the series before it. Each guest is notified once. */
export async function cancelLaterDates(db: Database, { eventId, hostId, now }: { eventId: string; hostId: string; now: Date }): Promise<CancelLaterResult> {
  return db.transaction(async (tx) => {
    const locked = await lockLaterDates(tx, { eventId, hostId, now });
    if (!locked.ok) return locked;
    const { series, current, dates } = locked;
    const guests = new Map<string, GuestDates>();
    const told = new Set<string>();
    const paidGuests = new Set<string>();
    const refundDue: string[] = [];
    for (const date of dates.filter((one) => isUpcoming(one, now))) {
      const result = await cancelLockedEvent(tx, date, now, told);
      if (!result.ok) return result;
      refundDue.push(...result.refundDue);
      for (const userId of result.paidGuestIds) paidGuests.add(userId);
      for (const userId of result.cancelledGuestIds) addGuestDate(guests, userId, date);
    }
    await endBefore(tx, { series, date: current.seriesDate });
    return { ok: true, guests: [...guests.values()].map((guest) => ({ ...guest, paid: paidGuests.has(guest.userId) })), refundDue };
  });
}
