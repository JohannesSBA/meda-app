import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { isEventKind, type EventKindName } from "@/lib/events/categories";
import { EVENT_PAYMENTS, type EventPayment } from "@/lib/events/payment";
import { EVENT_VISIBILITIES, type EventVisibility } from "@/lib/events/visibility";
import { addisAbabaToUtc } from "@/lib/time";
import type { RepeatState } from "@/lib/series/form";
import { isUuid } from "@/lib/uuid";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/**
 * Rules for creating an event (issue #26): what the form accepts and how it becomes a row.
 * Pure, so the form (client) and the Server Action share it.
 */

/** The types people pick from, grouped by category, live in lib/events/categories.ts. */
export type NewEventKind = EventKindName;

export const NEW_EVENT_LIMITS = {
  titleMax: 80,
  venueMax: 80,
  areaMax: 40,
  /** Durations offered, in minutes. */
  durations: [30, 45, 60, 90, 120, 180, 240, 360, 480],
  capacityMin: 2,
  capacityMax: 500,
  /** Highest price per spot, in ETB. */
  priceMaxEtb: 100_000,
  /** How soon an event may start: not in the past, with a little slack for slow typing. */
  earliestStartMinutes: 15,
} as const;

/** Addis Ababa city centre, where the location picker opens. */
export const DEFAULT_MAP_CENTER = { latitude: 9.0108, longitude: 38.7613 } as const;

export type NewEventInput = {
  title: string;
  kind: NewEventKind;
  venue: string;
  area: string;
  latitude: number;
  longitude: number;
  startsAt: Date;
  durationMinutes: number;
  priceSantim: number;
  /** How guests pay (MED-35). Only a partner's form asks; missing keeps an event as it is, and a new one online. */
  payment?: EventPayment;
  capacity: number;
  /** The partner's pitch or room (MED-58), or null for none. Only a partner's form asks; missing keeps an event as it is. */
  spaceId?: string | null;
};

export const NEW_EVENT_FIELDS = [
  "title",
  "kind",
  "venue",
  "area",
  "latitude",
  "longitude",
  "date",
  "time",
  "durationMinutes",
  "priceEtb",
  "payment",
  "capacity",
  "spaceId",
] as const;
export type NewEventField = (typeof NEW_EVENT_FIELDS)[number];

/** What the form shows after a failed submit: an error per field, and what was typed. */
export type NewEventFormState = {
  errors: Partial<Record<NewEventField, string>>;
  values: Record<NewEventField, string>;
  /** A problem with the whole form rather than one field (an event that has started, say). */
  formError?: string;
  /** The group game's "only members can book" box, kept ticked after a refused submit (issue #34). */
  membersOnly?: boolean;
  /** Who a partner chose to show the event to, kept after a refused submit (MED-19). */
  visibility?: EventVisibility;
  /** How a partner's event repeats, kept after a refused submit (MED-53). */
  repeat?: RepeatState;
} | null;

export type NewEventParse = { ok: true; input: NewEventInput } | { ok: false; state: NonNullable<NewEventFormState> };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/** Who a partner's form shows the event to (MED-19); undefined when it doesn't say. */
export function parseVisibility(formData: FormData): EventVisibility | undefined {
  return EVENT_VISIBILITIES.find((visibility) => visibility === formData.get("visibility"));
}

/** "150", "150.5" or "150.50" ETB to santim; null for anything else (negative, 3 decimals, text). */
export function etbToSantim(value: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** The other way round, as a form shows it: "150" or "150.50". */
export function santimToEtb(santim: number): string {
  return santim % 100 === 0 ? String(santim / 100) : (santim / 100).toFixed(2);
}

function wholeNumber(value: string): number | null {
  return /^\d{1,6}$/.test(value) ? Number(value) : null;
}

/** Degrees within `limit` either way, or null. */
export function parseCoordinate(value: string, limit: number): number | null {
  if (!/^-?\d{1,3}(\.\d{1,10})?$/.test(value)) return null;
  const number = Number(value);
  return Math.abs(number) <= limit ? number : null;
}

/**
 * Validates the "Host an event" form against the rules above. `now` decides what's in the past.
 * When editing an event, `editing` leaves the start-time lead check to `decideEventEdit`, which
 * knows the event's current start: a host can keep it even inside the last 15 minutes. Errors are
 * worded in `locale`.
 */
export function parseNewEvent(
  formData: FormData,
  now: Date,
  { editing = false, locale = DEFAULT_LOCALE }: { editing?: boolean; locale?: Locale } = {},
): NewEventParse {
  const values = Object.fromEntries(NEW_EVENT_FIELDS.map((field) => [field, text(formData, field)])) as Record<NewEventField, string>;
  const errors: Partial<Record<NewEventField, string>> = {};
  const say = EVENT_FORM_COPY[locale].errors;
  const limits = NEW_EVENT_LIMITS;

  if (!values.title) errors.title = say.titleRequired;
  else if (values.title.length > limits.titleMax) errors.title = say.tooLong(limits.titleMax);
  if (!isEventKind(values.kind)) errors.kind = say.kindRequired;
  if (!values.venue) errors.venue = say.venueRequired;
  else if (values.venue.length > limits.venueMax) errors.venue = say.tooLong(limits.venueMax);
  if (!values.area) errors.area = say.areaRequired;
  else if (values.area.length > limits.areaMax) errors.area = say.tooLong(limits.areaMax);

  const latitude = parseCoordinate(values.latitude, 90);
  const longitude = parseCoordinate(values.longitude, 180);
  if (latitude === null || longitude === null) errors.latitude = say.pinRequired;

  const startsAt = addisAbabaToUtc(values.date, values.time);
  if (!startsAt) {
    if (!values.date) errors.date = say.dateRequired;
    else if (!values.time) errors.time = say.timeRequired;
    else errors.date = say.dateInvalid;
  } else if (!editing && startsAt.getTime() < now.getTime() + limits.earliestStartMinutes * 60_000) {
    errors.date = say.inThePast;
  }

  const durationMinutes = wholeNumber(values.durationMinutes);
  if (durationMinutes === null || !(limits.durations as readonly number[]).includes(durationMinutes)) {
    errors.durationMinutes = say.durationRequired;
  }

  const priceSantim = etbToSantim(values.priceEtb === "" ? "0" : values.priceEtb);
  if (priceSantim === null) errors.priceEtb = say.priceInvalid;
  else if (priceSantim > limits.priceMaxEtb * 100) errors.priceEtb = say.priceTooHigh(limits.priceMaxEtb);

  const capacity = wholeNumber(values.capacity);
  if (capacity === null || capacity < limits.capacityMin || capacity > limits.capacityMax) {
    errors.capacity = say.capacityRange(limits.capacityMin, limits.capacityMax);
  }

  if (values.spaceId && !isUuid(values.spaceId)) errors.spaceId = say.spaceGone;

  if (Object.keys(errors).length > 0) return { ok: false, state: { errors, values } };
  return {
    ok: true,
    input: {
      title: values.title,
      kind: values.kind as NewEventKind,
      venue: values.venue,
      area: values.area,
      latitude: latitude as number,
      longitude: longitude as number,
      startsAt: startsAt as Date,
      durationMinutes: durationMinutes as number,
      priceSantim: priceSantim as number,
      // Nothing to pay means no way to pay it: a free event goes back to the ordinary value.
      payment: priceSantim === 0 ? "online" : EVENT_PAYMENTS.find((payment) => payment === values.payment),
      capacity: capacity as number,
      ...(formData.has("spaceId") ? { spaceId: values.spaceId || null } : {}),
    },
  };
}
