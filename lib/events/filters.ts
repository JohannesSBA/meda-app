import { EVENT_CATEGORIES, isEventKind, type EventCategoryId, type EventKindName } from "@/lib/events/categories";
import { parseCity, type CityId } from "@/lib/events/cities";
import { ADDIS_ABABA_UTC_OFFSET_HOURS, addisAbabaDate, addisAbabaToUtc } from "@/lib/time";

/**
 * Filters for browsing events (issue #63), shared by the list and the map. Pure: they are read
 * from the URL here and turned into SQL by `eventFiltersSql` in lib/events/queries.ts, so a
 * filtered search can be shared as a link and the database does the filtering.
 */

/** URL names of each filter, in one place so the form, the links and the map's API agree. */
export const FILTER_PARAMS = { kind: "kind", when: "when", price: "price", spots: "spots", city: "city" } as const;
/**
 * The form's date box. Its own name, because "when" is a choice there; the date counts only when
 * that choice is DATE_CHOICE. Links carry the date itself in `when`.
 */
export const DATE_INPUT_PARAM = "date";
/** The form's "Pick a date". */
const DATE_CHOICE = "date";

/** Prices the form offers as "up to", in birr. A link can still ask for any other amount. */
export const PRICE_STEPS_ETB = [100, 200, 500, 1000] as const;

/** Highest price a person can ask for, in birr; anything above means "any price". */
export const MAX_PRICE_FILTER_ETB = 100_000;

/** A whole category ("running") or one type ("5-a-side"). */
export type KindFilter = { category: EventCategoryId } | { kind: EventKindName };
/** Today, this weekend (Saturday and Sunday), or one Addis Ababa date ("2026-12-19"). */
export type WhenFilter = "today" | "weekend" | { date: string };
/** Free events only, or events that cost at most this many birr a spot. */
export type PriceFilter = "free" | { maxEtb: number };

export type EventFilters = {
  kind: KindFilter | null;
  when: WhenFilter | null;
  price: PriceFilter | null;
  /** Only events with at least one spot left. */
  hasSpots: boolean;
  /** Where to look. Not counted as a filter: people stay in one city while they browse. */
  city: CityId | null;
};

export const NO_FILTERS: EventFilters = { kind: null, when: null, price: null, hasSpots: false, city: null };

type Param = string | string[] | null | undefined;

function first(value: Param): string {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

function parseKind(value: string): KindFilter | null {
  const category = EVENT_CATEGORIES.find((candidate) => candidate.id === value);
  if (category) return { category: category.id };
  return isEventKind(value) ? { kind: value } : null;
}

function parseWhen(value: string): WhenFilter | null {
  if (value === "today" || value === "weekend") return value;
  // Only real dates: addisAbabaToUtc refuses "2026-02-30".
  return addisAbabaToUtc(value, "00:00") ? { date: value } : null;
}

function parseWhenFrom(get: (name: string) => Param): WhenFilter | null {
  const when = first(get(FILTER_PARAMS.when));
  if (when !== DATE_CHOICE) return parseWhen(when);
  const date = parseWhen(first(get(DATE_INPUT_PARAM)));
  return typeof date === "string" ? null : date;
}

function parsePrice(value: string): PriceFilter | null {
  if (value === "free") return "free";
  if (!/^\d{1,6}$/.test(value)) return null;
  const maxEtb = Number(value);
  if (maxEtb === 0) return "free";
  return maxEtb <= MAX_PRICE_FILTER_ETB ? { maxEtb } : null;
}

/** The filters in a URL's search params. Anything unknown or malformed is ignored, not an error. */
export function parseEventFilters(get: (name: string) => Param): EventFilters {
  return {
    kind: parseKind(first(get(FILTER_PARAMS.kind))),
    when: parseWhenFrom(get),
    price: parsePrice(first(get(FILTER_PARAMS.price))),
    hasSpots: first(get(FILTER_PARAMS.spots)) === "1",
    city: parseCity(first(get(FILTER_PARAMS.city))),
  };
}

/** The filters as URL search params, the inverse of parseEventFilters; unset filters are left out. */
export function eventFilterParams(filters: EventFilters): [string, string][] {
  const params: [string, string][] = [];
  if (filters.kind) params.push([FILTER_PARAMS.kind, "category" in filters.kind ? filters.kind.category : filters.kind.kind]);
  if (filters.when) params.push([FILTER_PARAMS.when, typeof filters.when === "string" ? filters.when : filters.when.date]);
  if (filters.price) params.push([FILTER_PARAMS.price, filters.price === "free" ? "free" : String(filters.price.maxEtb)]);
  if (filters.hasSpots) params.push([FILTER_PARAMS.spots, "1"]);
  if (filters.city) params.push([FILTER_PARAMS.city, filters.city]);
  return params;
}

/** How many filters are set, the city aside. */
export function countFilters(filters: EventFilters): number {
  return eventFilterParams({ ...filters, city: null }).length;
}

export function hasFilters(filters: EventFilters): boolean {
  return countFilters(filters) > 0;
}

/** The event types a kind filter matches. */
export function kindsFor(filter: KindFilter): readonly string[] {
  if ("kind" in filter) return [filter.kind];
  return EVENT_CATEGORIES.find((category) => category.id === filter.category)?.kinds ?? [];
}

const DAY_MS = 86_400_000;

/** The UTC instant an Addis Ababa date starts. */
function startOfAddisDay(date: string): Date {
  const start = addisAbabaToUtc(date, "00:00");
  if (!start) throw new Error(`Not a date: ${date}`);
  return start;
}

/**
 * The span of time a "when" filter covers, `from` inclusive and `to` exclusive, in Addis Ababa
 * days. "This weekend" is the coming Saturday and Sunday, or the rest of it while it's on.
 * An event matches when it starts inside the span.
 */
export function whenRange(filter: WhenFilter, now: Date): { from: Date; to: Date } {
  if (typeof filter !== "string") {
    const from = startOfAddisDay(filter.date);
    return { from, to: new Date(from.getTime() + DAY_MS) };
  }
  const today = startOfAddisDay(addisAbabaDate(now));
  if (filter === "today") return { from: today, to: new Date(today.getTime() + DAY_MS) };
  // Day of the week in Addis Ababa: 0 is Sunday, 6 is Saturday.
  const weekday = new Date(now.getTime() + ADDIS_ABABA_UTC_OFFSET_HOURS * 3_600_000).getUTCDay();
  const daysToSaturday = weekday === 0 ? -1 : 6 - weekday;
  const saturday = new Date(today.getTime() + daysToSaturday * DAY_MS);
  return { from: saturday, to: new Date(saturday.getTime() + 2 * DAY_MS) };
}
