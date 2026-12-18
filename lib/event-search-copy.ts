/** Words on the event search results page, in one place so they can be translated later. */
export const EVENT_SEARCH_COPY = {
  metaTitle: "Events · Meda",
  allTitle: "Upcoming events",
  resultsTitle: (query: string) => `Events matching “${query}”`,
  matchHint: "Searches event names, sports, venues and areas.",
  resultsLabel: "Events",
  loading: "Loading events",
  empty: {
    title: (query: string) => `No upcoming events match “${query}”`,
    body: "Check the spelling, or try a venue, an area such as Bole, or a sport.",
    showAll: "See all upcoming events",
  },
  pastEnd: {
    title: (page: number) => `Nothing on page ${page}`,
    body: "There are fewer results than that now. Events may have finished or been removed.",
    firstPage: "Back to the first page",
  },
  noEvents: {
    title: "No upcoming events yet",
    body: "Events show up here as soon as someone creates one.",
  },
  views: { label: "Show events as", list: "List", map: "Map" },
  map: {
    title: "Events on the map",
    hint: "Upcoming events in the area you're looking at. Move the map to see more.",
    label: "Map of upcoming events",
    nearMe: "Near me",
    locating: "Finding you…",
    locationFailed: "We couldn't get your location, so the map stays on Addis Ababa.",
    loading: "Loading events…",
    failed: "Events didn't load for this area. Move the map to try again.",
    count: (shown: number, truncated: boolean) =>
      shown === 0 ? "No upcoming events here. Zoom out or move the map." : truncated ? `Showing the first ${shown} events here. Zoom in to see the rest.` : shown === 1 ? "1 event here." : `${shown} events here.`,
    tooWide: "Zoom in to see events.",
    spotsLeft: (left: number) => (left === 0 ? "Full" : left === 1 ? "1 spot left" : `${left} spots left`),
    open: "Open event",
  },
  error: {
    title: "Events didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;
