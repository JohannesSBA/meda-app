import { formatEtb } from "@/lib/format";

/** Words on an event's own page, in one place so they can be translated later. */
export const EVENT_PAGE_COPY = {
  metaTitle: (title: string) => `${title} · Meda`,
  notFound: {
    title: "We couldn't find that event",
    body: "It may have been removed, or the link is wrong.",
    browse: "See upcoming events",
  },
  loading: "Loading the event",
  back: "All events",
  when: "When",
  where: "Where",
  price: "Price",
  spots: "Spots",
  host: "Host",
  unknownHost: "A Meda host",
  group: "Group",
  membersOnlyGame: (group: string) => `${group} (members only)`,
  pricePerSpot: (santim: number) => (santim === 0 ? "Free" : `${formatEtb(santim)} a spot`),
  spotsLeft: (left: number, capacity: number) =>
    left === 0 ? `Full · all ${capacity} taken` : `${left} of ${capacity} left`,
  minutes: (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} min`;
    return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  },
  mapTitle: (venue: string) => `Map of ${venue}`,
  directions: "Directions",
  actions: {
    signInToBook: "Sign in to book",
    hosting: "You're hosting this event.",
    yourEvents: "See your events",
    checkIn: "Check people in",
    manage: "Manage event",
    cancelled: "This event was cancelled.",
    finished: "This event has finished.",
    started: "This event has started, so booking is closed.",
    full: "This event is full.",
  },
  error: {
    title: "This event didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
  share: {
    description: (when: string, place: string) => `${when} · ${place}`,
  },
} as const;
