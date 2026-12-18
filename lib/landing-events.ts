import { groupEventsByDay, sortByStart, type EventDay, type EventListing } from "@/lib/events/rules";
import { FEATURED_EVENT_ID, SAMPLE_EVENTS } from "@/lib/sample-events";

export type LandingEvents = {
  /** The first upcoming event, shown in the opening. */
  next: EventListing;
  /** The next few after it. */
  later: EventListing[];
  days: EventDay[];
  /** The event opened in detail and used in the booking preview. */
  featured: EventListing;
};

const LATER_COUNT = 3;

/**
 * Picks what the landing page shows from a list of events.
 * Takes the events as an argument so the selection can be tested and,
 * later, fed with real data instead of samples.
 */
export function getLandingEvents(
  events: readonly EventListing[] = SAMPLE_EVENTS,
  featuredId: string = FEATURED_EVENT_ID,
): LandingEvents {
  const sorted = sortByStart(events);
  const [next, ...rest] = sorted;
  if (!next) {
    throw new Error("The landing page needs at least one event");
  }
  const featured = sorted.find((event) => event.id === featuredId) ?? next;
  return {
    next,
    later: rest.slice(0, LATER_COUNT),
    days: groupEventsByDay(sorted),
    featured,
  };
}
