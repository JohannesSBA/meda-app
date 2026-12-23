import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { parseNewEvent, type NewEventFormState, type NewEventInput } from "@/lib/events/new-event";
import { dayStart, parseDay } from "@/lib/organizations/calendar";
import { SERIES_COPY } from "@/lib/series-copy";
import { MONTH_WEEKS, SERIES_LIMITS, SERIES_REPEATS, seriesDates, WEEKDAYS, type SeriesPattern } from "@/lib/series/rules";
import { addisAbabaDate } from "@/lib/time";

/** The "Repeats" part of a partner's new event form (MED-53). Pure, so the form and the Server Action share it. */

export const REPEAT_CHOICES = ["no", ...SERIES_REPEATS] as const;
export const ENDINGS = ["never", "on", "after"] as const;

/** What was picked and typed. A field its choice hides isn't sent, so it reads as its first option. */
export type RepeatValues = {
  repeats: (typeof REPEAT_CHOICES)[number];
  intervalWeeks: number;
  weekdays: number[];
  monthWeek: number;
  monthDay: number;
  ends: (typeof ENDINGS)[number];
  endsOn: string;
  maxDates: string;
};
export type RepeatField = "weekdays" | "endsOn" | "maxDates";
export type RepeatState = { values: RepeatValues; errors: Partial<Record<RepeatField, string>> };

const INTERVALS = Array.from({ length: SERIES_LIMITS.intervalMax }, (_, index) => index + 1);

/** The option that was sent, or the first one when it isn't an option. */
function pick<Option extends string | number>(options: readonly Option[], sent: FormDataEntryValue | null): Option {
  return options.find((option) => String(option) === sent) ?? options[0];
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function parseRepeat(formData: FormData): RepeatValues {
  const days = formData.getAll("weekdays");
  return {
    repeats: pick(REPEAT_CHOICES, formData.get("repeats")),
    intervalWeeks: pick(INTERVALS, formData.get("intervalWeeks")),
    weekdays: WEEKDAYS.filter((day) => days.includes(String(day))),
    monthWeek: pick(MONTH_WEEKS, formData.get("monthWeek")),
    monthDay: pick(WEEKDAYS, formData.get("monthDay")),
    ends: pick(ENDINGS, formData.get("ends")),
    endsOn: text(formData, "endsOn"),
    maxDates: text(formData, "maxDates"),
  };
}

function repeatErrors(values: RepeatValues, locale: Locale, datesMin: number = SERIES_LIMITS.datesMin): RepeatState["errors"] {
  const say = SERIES_COPY[locale].form.errors;
  const { datesMax } = SERIES_LIMITS;
  const errors: RepeatState["errors"] = {};
  if (values.repeats === "weekly" && values.weekdays.length === 0) errors.weekdays = say.weekdays;
  if (values.ends === "on" && !parseDay(values.endsOn)) errors.endsOn = say.endsOn;
  if (values.ends === "after" && !(/^\d{1,3}$/.test(values.maxDates) && Number(values.maxDates) >= datesMin && Number(values.maxDates) <= datesMax)) {
    errors.maxDates = say.maxDates(datesMin, datesMax);
  }
  return errors;
}

function toPattern(values: RepeatValues, repeats: SeriesPattern["repeats"], startsOn: string): SeriesPattern {
  const isWeekly = repeats === "weekly";
  return {
    repeats,
    intervalWeeks: isWeekly ? values.intervalWeeks : null,
    weekdays: isWeekly ? values.weekdays : [values.monthDay],
    monthWeek: isWeekly ? null : values.monthWeek,
    startsOn,
    endsOn: values.ends === "on" ? values.endsOn : null,
    maxDates: values.ends === "after" ? Number(values.maxDates) : null,
  };
}

/** A pattern as the form's starting values (MED-54). */
export function repeatValues({ repeats, intervalWeeks, weekdays, monthWeek, endsOn, maxDates }: SeriesPattern): RepeatValues {
  return {
    repeats,
    intervalWeeks: intervalWeeks ?? 1,
    weekdays,
    monthWeek: monthWeek ?? 1,
    monthDay: weekdays[0],
    ends: endsOn ? "on" : maxDates ? "after" : "never",
    endsOn: endsOn ?? "",
    maxDates: maxDates === null ? "" : String(maxDates),
  };
}

/**
 * How a date and the later ones repeat, from their edit form (MED-54). No pattern when the form doesn't
 * say, because recurring events were off when it was shown. One date left is enough here.
 */
export function parseLaterRepeat(formData: FormData, locale: Locale): { ok: true; repeats?: SeriesPattern } | { ok: false; repeat: RepeatState } {
  const values = parseRepeat(formData);
  if (values.repeats === "no") return { ok: true };
  const errors = repeatErrors(values, locale, 1);
  return Object.keys(errors).length > 0 ? { ok: false, repeat: { values, errors } } : { ok: true, repeats: toPattern(values, values.repeats, text(formData, "date")) };
}

export type RepeatingEventParse =
  | { ok: true; /** The event, or the first date of a series. */ input: NewEventInput; repeats?: SeriesPattern }
  | { ok: false; state: NonNullable<NewEventFormState> };

/**
 * Validates a partner's new event with how it repeats. The date typed is where a series starts; its
 * first date is the first matching day from there, and that one mustn't be in the past.
 */
export function parseRepeatingEvent(formData: FormData, now: Date, locale: Locale = DEFAULT_LOCALE): RepeatingEventParse {
  const values = parseRepeat(formData);
  const startsOn = text(formData, "date");
  const errors = values.repeats === "no" ? {} : repeatErrors(values, locale);
  const pattern = values.repeats !== "no" && Object.keys(errors).length === 0 && dayStart(startsOn) ? toPattern(values, values.repeats, startsOn) : undefined;

  const details = new FormData();
  for (const [key, value] of formData) details.append(key, value);
  if (pattern) {
    const [first] = seriesDates(pattern, addisAbabaDate(now));
    if (first) details.set("date", first);
    else errors.endsOn = SERIES_COPY[locale].form.errors.noDates;
  }

  const parsed = parseNewEvent(details, now, { locale });
  if (parsed.ok && Object.keys(errors).length === 0) return { ok: true, input: parsed.input, repeats: pattern };
  const state = parsed.ok ? { errors: {}, values: Object.fromEntries(formData) as NonNullable<NewEventFormState>["values"] } : parsed.state;
  return { ok: false, state: { ...state, values: { ...state.values, date: startsOn }, repeat: { values, errors } } };
}
