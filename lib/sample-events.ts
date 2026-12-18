import type { EventListing } from "@/lib/events/rules";

/**
 * Example listings for the landing page while Meda has no event data yet.
 * They are labelled as samples on the page. Replace with real data once events exist.
 * Times are UTC; Addis Ababa is UTC+3, so 13:00Z is 4:00 PM EAT.
 */
export const SAMPLE_EVENTS: readonly EventListing[] = [
  {
    id: "bole-five-a-side",
    title: "Saturday 5-a-side",
    kind: "Pickup game",
    venue: "Bole community pitch",
    area: "Bole",
    startsAt: "2026-12-19T13:00:00Z",
    durationMinutes: 90,
    priceSantim: 15000,
    capacity: 10,
    spotsLeft: 4,
  },
  {
    id: "kazanchis-morning",
    title: "Early kick-about",
    kind: "Pickup game",
    venue: "Kazanchis turf",
    area: "Kazanchis",
    startsAt: "2026-12-19T04:00:00Z",
    durationMinutes: 60,
    priceSantim: 10000,
    capacity: 14,
    spotsLeft: 9,
  },
  {
    id: "cmc-league",
    title: "Neighbourhood league, week 6",
    kind: "League match",
    venue: "CMC sports ground",
    area: "CMC",
    startsAt: "2026-12-20T12:00:00Z",
    durationMinutes: 120,
    priceSantim: 5000,
    capacity: 200,
    spotsLeft: 120,
  },
  {
    id: "sarbet-u15",
    title: "Under-15 training",
    kind: "Training",
    venue: "Sarbet field",
    area: "Sarbet",
    startsAt: "2026-12-20T06:30:00Z",
    durationMinutes: 90,
    priceSantim: 0,
    capacity: 24,
    spotsLeft: 0,
  },
  {
    id: "gerji-cup",
    title: "Gerji 7-a-side cup",
    kind: "Tournament",
    venue: "Gerji youth centre",
    area: "Gerji",
    startsAt: "2026-12-21T07:00:00Z",
    durationMinutes: 360,
    priceSantim: 70000,
    capacity: 8,
    spotsLeft: 3,
  },
];

/** The listing the page opens up in detail and uses for the booking preview. */
export const FEATURED_EVENT_ID = "bole-five-a-side";
