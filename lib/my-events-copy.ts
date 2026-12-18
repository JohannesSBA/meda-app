import type { MyEventRole } from "@/lib/events/rules";

/** Words on the "Your events" page, in one place so they can be translated later. */
export const MY_EVENTS_COPY = {
  metaTitle: "Your events · Meda",
  title: "Your events",
  intro: "Events you host and the ones you've booked a spot for.",
  upcoming: "Coming up",
  finished: "Finished",
  loading: "Loading your events",
  role: (role: MyEventRole): string => {
    if (role.kind === "hosting") return "You're hosting";
    const spots = role.spots === 1 ? "1 spot" : `${role.spots} spots`;
    return role.status === "pending" ? `Booked ${spots} · waiting for payment` : `Booked ${spots}`;
  },
  empty: {
    title: "No events yet",
    body: "When you book a spot or host an event, it shows up here.",
    browse: "Find an event",
    host: "Host an event",
  },
  pastEnd: {
    title: (page: number) => `Nothing on page ${page}`,
    body: "Your list is shorter than that now.",
    firstPage: "Back to the first page",
  },
  error: {
    title: "Your events didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;
