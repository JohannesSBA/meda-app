import { isEventKind } from "@/lib/events/categories";
import { parseSearchQuery } from "@/lib/events/search";
import { parseDay } from "@/lib/organizations/calendar";
import { isUuid } from "@/lib/uuid";

/** What a partner's event list and its export are narrowed to (MED-57), read from the address and written back to it. Pure. */

export type WorkspaceView = "upcoming" | "past";

/** `stopped`: Meda stopped its bookings, to check it or after reports. */
export const EVENT_STATES = ["on", "stopped", "cancelled"] as const;
export type EventState = (typeof EVENT_STATES)[number];

export type EventsFilter = {
  /** Ignored once there are dates, which can reach both ways from today. */
  view: WorkspaceView;
  /** Words that must all be in the title, venue or area. */
  query: string;
  /** Days in Addis Ababa, both included. */
  from: string | null;
  to: string | null;
  kind: string | null;
  seriesId: string | null;
  /** The pitch or room (MED-58). */
  spaceId: string | null;
  state: EventState | null;
};

export type SearchParams = Record<string, string | string[] | undefined>;

/** `?view=past`, or upcoming for anything else. */
export function parseView(value: string | string[] | undefined): WorkspaceView {
  return value === "past" ? "past" : "upcoming";
}

const parseId = (value: string | string[] | undefined) => (typeof value === "string" && isUuid(value) ? value : null);

/** `?pitch=`, for the calendar too. */
export function parsePitch(params: SearchParams): string | null {
  return parseId(params.pitch);
}

/** Anything that can't be a choice is left out, so a hand-edited address shows more events, never an error. */
export function parseEventsFilter(params: SearchParams): EventsFilter {
  const { kind, series, status } = params;
  const days = [parseDay(params.from), parseDay(params.to)] as const;
  const [from, to] = days[0] && days[1] && days[0] > days[1] ? [days[1], days[0]] : days;
  return {
    view: parseView(params.view),
    query: parseSearchQuery(params.q),
    from,
    to,
    kind: typeof kind === "string" && isEventKind(kind) ? kind : null,
    seriesId: parseId(series),
    spaceId: parsePitch(params),
    state: EVENT_STATES.find((state) => state === status) ?? null,
  };
}

export function hasDates({ from, to }: Pick<EventsFilter, "from" | "to">): boolean {
  return from !== null || to !== null;
}

/** Whether anything but the search box and the view narrows the list. */
export function hasChoices({ kind, seriesId, spaceId, state, ...filter }: EventsFilter): boolean {
  return hasDates(filter) || [kind, seriesId, spaceId, state].some((choice) => choice !== null);
}

/** The address of `path` with the same events, leaving out what is already the default. */
export function eventsHref(path: string, { view, query, from, to, kind, seriesId, spaceId, state, page = 1 }: Partial<EventsFilter> & { page?: number }): string {
  const values = { view: view === "past" ? view : null, q: query, from, to, kind, series: seriesId, pitch: spaceId, status: state, page: page > 1 ? String(page) : null };
  const params = new URLSearchParams(Object.entries(values).flatMap(([name, value]) => (value ? [[name, value]] : [])));
  return params.size > 0 ? `${path}?${params}` : path;
}
