import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import type { EventRow } from "@/lib/db/schema";
import { hasStarted } from "@/lib/events/rules";
import { NEW_EVENT_LIMITS, santimToEtb, type NewEventField, type NewEventInput } from "@/lib/events/new-event";
import { addisAbabaDate, addisAbabaTime } from "@/lib/time";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/**
 * Rules for a host changing or cancelling their event (issue #32). Pure: the service reads the
 * event and its bookings under a row lock and writes what these decide.
 */

type Editable = Pick<
  EventRow,
  "title" | "kind" | "venue" | "area" | "latitude" | "longitude" | "startsAt" | "durationMinutes" | "priceSantim" | "payment" | "capacity" | "cancelledAt" | "spaceId"
>;

/** The event as the edit form's starting values (the same fields the "Host an event" form has). */
export function eventFormValues(event: Editable): Record<NewEventField, string> {
  return {
    title: event.title,
    kind: event.kind,
    venue: event.venue,
    area: event.area,
    latitude: String(event.latitude),
    longitude: String(event.longitude),
    date: addisAbabaDate(event.startsAt),
    time: addisAbabaTime(event.startsAt),
    durationMinutes: String(event.durationMinutes),
    priceEtb: santimToEtb(event.priceSantim),
    payment: event.payment,
    capacity: String(event.capacity),
    spaceId: event.spaceId ?? "",
  };
}

/** A new event's starting values, copied from one that exists (MED-57). It needs a day of its own. */
export function copiedFormValues(event: Editable): Record<NewEventField, string> {
  return { ...eventFormValues(event), date: "" };
}

export type EditRefusal = "started" | "cancelled";

export type EditDecision =
  | { ok: true; notifyGuests: boolean }
  | { ok: false; reason: EditRefusal }
  | { ok: false; errors: Partial<Record<NewEventField, string>> };

/**
 * Whether the host may save `input` over `current`. Once people have booked: capacity can't drop
 * below the spots they hold, and neither the price nor how it is paid can change (they agreed to,
 * and may have paid, the old one). How it is paid is also kept once anyone went to pay on Meda, because Chapa
 * can still confirm a payment after its hold ran out, and while a payment to the partner stands, because it
 * counts again when the guest books again. Guests are told when the time or the place changes. Errors are worded in `locale`.
 */
export function decideEventEdit({
  current,
  input,
  heldSpots,
  hasBookings,
  hasPayments,
  now,
  locale = DEFAULT_LOCALE,
}: {
  locale?: Locale;
  current: Editable;
  input: NewEventInput;
  heldSpots: number;
  hasBookings: boolean;
  /** Whether anyone ever went to pay on Meda for this event, or the partner still has money a guest paid directly. */
  hasPayments: boolean;
  now: Date;
}): EditDecision {
  if (current.cancelledAt) return { ok: false, reason: "cancelled" };
  if (hasStarted(current, now)) return { ok: false, reason: "started" };
  const say = EVENT_FORM_COPY[locale].errors;
  const errors: Partial<Record<NewEventField, string>> = {};
  // A new start time needs the same lead as a new event; keeping the current one is always fine.
  const startMoved = input.startsAt.getTime() !== current.startsAt.getTime();
  if (startMoved && input.startsAt.getTime() < now.getTime() + NEW_EVENT_LIMITS.earliestStartMinutes * 60_000) {
    errors.date = say.inThePast;
  }
  if (input.capacity < heldSpots) errors.capacity = say.belowBooked(heldSpots);
  if (hasBookings && input.priceSantim !== current.priceSantim) errors.priceEtb = say.priceLocked;
  else if ((hasBookings || hasPayments) && (input.payment ?? current.payment) !== current.payment) errors.payment = say.paymentLocked;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const moved =
    input.startsAt.getTime() !== current.startsAt.getTime() ||
    input.durationMinutes !== current.durationMinutes ||
    input.venue !== current.venue ||
    input.area !== current.area ||
    input.latitude !== current.latitude ||
    input.longitude !== current.longitude;
  return { ok: true, notifyGuests: moved && hasBookings };
}

/** A host can cancel their event until it starts, once. */
export function decideEventCancel(current: Pick<EventRow, "startsAt" | "cancelledAt">, now: Date): { ok: true } | { ok: false; reason: EditRefusal } {
  if (current.cancelledAt) return { ok: false, reason: "cancelled" };
  if (hasStarted(current, now)) return { ok: false, reason: "started" };
  return { ok: true };
}
