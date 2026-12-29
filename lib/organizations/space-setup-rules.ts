import { etbToSantim, NEW_EVENT_LIMITS, parseCoordinate } from "@/lib/events/new-event";
import type { SpaceClosureRow, SpaceHoursRow } from "@/lib/db/schema";
import { addisAbabaToUtc } from "@/lib/time";

/** A pitch's hourly rate, opening hours and closures (MED-60), as their forms send them. Pure. */

export const CLOSURE_LIMITS = { reasonMax: 60, daysMax: 366 } as const;

/** Monday is 1. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const MIDNIGHT = 24 * 60;

export type DayHours = Pick<SpaceHoursRow, "weekday" | "opensMinute" | "closesMinute">;
/** What a weekday's two time fields hold, "HH:MM" or empty. */
export type TypedHours = Record<Weekday, { opens: string; closes: string }>;

/** Minutes after midnight for "HH:MM", or null when it isn't a time. */
export function timeToMinutes(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** "HH:MM" for a time field. The end of the day is "00:00". */
export function minutesToTime(minutes: number): string {
  const ofDay = minutes % MIDNIGHT;
  return `${String(Math.floor(ofDay / 60)).padStart(2, "0")}:${String(ofDay % 60).padStart(2, "0")}`;
}

/** The time fields that show the saved hours. */
export function typedHours(hours: readonly DayHours[]): TypedHours {
  const entries = WEEKDAYS.map((weekday) => {
    const day = hours.find((row) => row.weekday === weekday);
    return [weekday, day ? { opens: minutesToTime(day.opensMinute), closes: minutesToTime(day.closesMinute) } : { opens: "", closes: "" }];
  });
  return Object.fromEntries(entries) as TypedHours;
}

/** The same opening hours on every day of the week. */
export function everyDay(times: TypedHours[Weekday]): TypedHours {
  return Object.fromEntries(WEEKDAYS.map((weekday) => [weekday, times])) as TypedHours;
}

export function isSameEveryDay(hours: TypedHours): boolean {
  return WEEKDAYS.every((weekday) => hours[weekday].opens === hours[1].opens && hours[weekday].closes === hours[1].closes);
}

/** Days in a row with the same hours, such as Monday to Friday, in the order of the week. A closed day is in none. */
export function hoursRuns(hours: readonly DayHours[]): (Pick<DayHours, "opensMinute" | "closesMinute"> & { from: Weekday; to: Weekday })[] {
  const runs: ReturnType<typeof hoursRuns> = [];
  for (const weekday of WEEKDAYS) {
    const day = hours.find((row) => row.weekday === weekday);
    if (!day) continue;
    const last = runs.at(-1);
    if (last?.to === weekday - 1 && last.opensMinute === day.opensMinute && last.closesMinute === day.closesMinute) last.to = weekday;
    else runs.push({ from: weekday, to: weekday, opensMinute: day.opensMinute, closesMinute: day.closesMinute });
  }
  return runs;
}

const typed = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

type HoursProblem = "half" | "order";
export type SetupValues = { rate: string; hours: TypedHours };
export type SetupErrors = { rate?: "invalid"; hours: Partial<Record<Weekday, HoursProblem>> };
export type SpaceSetup = { hourlyRateSantim: number | null; hours: DayHours[] };

/** One weekday's opening hours, null when it's closed. A closing time of 00:00 is the end of that day. */
function parseDay(weekday: Weekday, { opens, closes }: { opens: string; closes: string }): { day: DayHours | null } | { problem: HoursProblem } {
  if (!opens && !closes) return { day: null };
  const opensMinute = timeToMinutes(opens);
  const closesMinute = timeToMinutes(closes);
  if (opensMinute === null || closesMinute === null) return { problem: "half" };
  const day = { weekday, opensMinute, closesMinute: closesMinute || MIDNIGHT };
  return day.opensMinute < day.closesMinute ? { day } : { problem: "order" };
}

/** The hourly rate and the opening hours. An empty rate, and a day with both times empty, are left unset. */
export function parseSpaceSetup(formData: FormData): { ok: true; setup: SpaceSetup } | { ok: false; errors: SetupErrors; values: SetupValues } {
  const rate = typed(formData, "rate");
  const hours = Object.fromEntries(WEEKDAYS.map((weekday) => [weekday, { opens: typed(formData, `opens-${weekday}`), closes: typed(formData, `closes-${weekday}`) }])) as TypedHours;
  const hourlyRateSantim = rate === "" ? null : etbToSantim(rate);
  const isRateValid = rate === "" || (hourlyRateSantim !== null && hourlyRateSantim > 0 && hourlyRateSantim <= NEW_EVENT_LIMITS.priceMaxEtb * 100);

  const days = WEEKDAYS.map((weekday) => ({ weekday, parsed: parseDay(weekday, hours[weekday]) }));
  const problems = Object.fromEntries(days.flatMap(({ weekday, parsed }) => ("problem" in parsed ? [[weekday, parsed.problem]] : []))) as SetupErrors["hours"];
  if (!isRateValid || Object.keys(problems).length > 0) {
    return { ok: false, errors: { ...(isRateValid ? {} : { rate: "invalid" as const }), hours: problems }, values: { rate, hours } };
  }
  return { ok: true, setup: { hourlyRateSantim, hours: days.flatMap(({ parsed }) => ("day" in parsed && parsed.day ? [parsed.day] : [])) } };
}

export type ClosureInput = Pick<SpaceClosureRow, "reason" | "startsAt" | "endsAt">;
export const CLOSURE_FIELDS = ["reason", "fromDate", "fromTime", "toDate", "toTime"] as const;
export type ClosureValues = Record<(typeof CLOSURE_FIELDS)[number], string>;
type ClosureProblem = "reason-required" | "reason-too-long" | "start-invalid" | "end-invalid" | "order" | "past" | "too-long";
/** The input each problem is shown under. */
export const CLOSURE_PROBLEM_FIELD = {
  "reason-required": "reason",
  "reason-too-long": "reason",
  "start-invalid": "fromDate",
  "end-invalid": "toDate",
  order: "toDate",
  past: "toDate",
  "too-long": "toDate",
} as const satisfies Record<ClosureProblem, keyof ClosureValues>;

/** When a pitch can't be used. It may have started already, but not ended. */
export function parseClosure(formData: FormData, now: Date): { ok: true; closure: ClosureInput; values: ClosureValues } | { ok: false; reason: ClosureProblem; values: ClosureValues } {
  const values = Object.fromEntries(CLOSURE_FIELDS.map((field) => [field, typed(formData, field).replace(/\s+/g, " ")])) as ClosureValues;
  const refuse = (reason: ClosureProblem) => ({ ok: false, reason, values }) as const;
  if (!values.reason) return refuse("reason-required");
  if (values.reason.length > CLOSURE_LIMITS.reasonMax) return refuse("reason-too-long");
  const startsAt = addisAbabaToUtc(values.fromDate, values.fromTime);
  if (!startsAt) return refuse("start-invalid");
  const endsAt = addisAbabaToUtc(values.toDate, values.toTime);
  if (!endsAt) return refuse("end-invalid");
  if (endsAt <= startsAt) return refuse("order");
  if (endsAt <= now) return refuse("past");
  if (endsAt.getTime() - startsAt.getTime() > CLOSURE_LIMITS.daysMax * 24 * 3_600_000) return refuse("too-long");
  return { ok: true, closure: { reason: values.reason, startsAt, endsAt }, values };
}

export const PLACE_FIELDS = ["area", "latitude", "longitude"] as const;
export type PlaceValues = Record<(typeof PLACE_FIELDS)[number], string>;
export type VenuePlace = { area: string; latitude: number; longitude: number };
export type PlaceErrors = { area?: "required" | "too-long"; pin?: "required" };

/** Where the venue is: its area and a pin. */
export function parsePlace(formData: FormData): { ok: true; place: VenuePlace; values: PlaceValues } | { ok: false; errors: PlaceErrors; values: PlaceValues } {
  const values = Object.fromEntries(PLACE_FIELDS.map((field) => [field, typed(formData, field).replace(/\s+/g, " ")])) as PlaceValues;
  const latitude = parseCoordinate(values.latitude, 90);
  const longitude = parseCoordinate(values.longitude, 180);
  const errors: PlaceErrors = {};
  if (!values.area) errors.area = "required";
  else if (values.area.length > NEW_EVENT_LIMITS.areaMax) errors.area = "too-long";
  if (latitude === null || longitude === null) return { ok: false, errors: { ...errors, pin: "required" }, values };
  return errors.area ? { ok: false, errors, values } : { ok: true, place: { area: values.area, latitude, longitude }, values };
}
