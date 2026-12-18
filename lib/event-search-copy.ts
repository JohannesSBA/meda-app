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
  error: {
    title: "Events didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;
