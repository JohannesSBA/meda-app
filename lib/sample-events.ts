import type { EventListing } from "@/lib/events/rules";

/**
 * Example listings for the landing page while Meda has no event data yet.
 * They are labelled as samples on the page. Replace with real data once events exist.
 * They span several kinds of event on purpose (issue #47): Meda is for any gathering, not one sport.
 * Every `kind` is a type from lib/events/categories.ts.
 * Times are UTC; Addis Ababa is UTC+3, so 13:00Z is 4:00 PM EAT.
 */
export const SAMPLE_EVENTS: readonly EventListing[] = [
  {
    id: "meskel-square-run",
    title: "Saturday group run",
    kind: "Group run",
    venue: "Meskel Square",
    area: "Kirkos",
    startsAt: "2026-12-19T03:30:00Z",
    durationMinutes: 75,
    priceSantim: 0,
    capacity: 60,
    spotsLeft: 22,
  },
  {
    id: "friendship-park-yoga",
    title: "Morning yoga in the park",
    kind: "Yoga",
    venue: "Friendship Park",
    area: "Arada",
    startsAt: "2026-12-19T05:00:00Z",
    durationMinutes: 60,
    priceSantim: 25000,
    capacity: 20,
    spotsLeft: 4,
  },
  {
    id: "bole-five-a-side",
    title: "Saturday 5-a-side",
    kind: "5-a-side",
    venue: "Bole community pitch",
    area: "Bole",
    startsAt: "2026-12-19T13:00:00Z",
    durationMinutes: 90,
    priceSantim: 15000,
    capacity: 10,
    spotsLeft: 4,
  },
  {
    id: "entoto-hike",
    title: "Entoto hills hike",
    kind: "Hike",
    venue: "Entoto Park gate",
    area: "Gullele",
    startsAt: "2026-12-20T04:00:00Z",
    durationMinutes: 240,
    priceSantim: 30000,
    capacity: 25,
    spotsLeft: 9,
  },
  {
    id: "piassa-open-mic",
    title: "Open mic night",
    kind: "Open mic",
    venue: "Piassa café",
    area: "Piassa",
    startsAt: "2026-12-20T16:00:00Z",
    durationMinutes: 150,
    priceSantim: 0,
    capacity: 40,
    spotsLeft: 0,
  },
  {
    id: "sarbet-workshop",
    title: "Product design workshop",
    kind: "Workshop",
    venue: "Sarbet co-working hall",
    area: "Sarbet",
    startsAt: "2026-12-21T07:00:00Z",
    durationMinutes: 180,
    priceSantim: 50000,
    capacity: 30,
    spotsLeft: 12,
  },
];

/** The listing the page opens up in detail and uses for the booking preview. */
export const FEATURED_EVENT_ID = "friendship-park-yoga";
