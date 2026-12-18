import type { MyEventRole } from "@/lib/events/rules";
import { defineCopies } from "@/lib/i18n/copy";

/** Words on the "Your events" page, in one place so they can be translated later. */
const en = {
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

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const MY_EVENTS_COPY = defineCopies(en, {
  metaTitle: "ዝግጅቶችዎ · Meda",
  title: "ዝግጅቶችዎ",
  intro: "እርስዎ የሚያዘጋጇቸው ዝግጅቶች እና ቦታ የያዙባቸው።",
  upcoming: "የሚመጡ",
  finished: "ያለፉ",
  loading: "ዝግጅቶችዎ እየተጫኑ ነው",
  role: (role: MyEventRole): string => {
    if (role.kind === "hosting") return "እርስዎ ያዘጋጁት";
    const spots = role.spots === 1 ? "1 ቦታ" : `${role.spots} ቦታዎች`;
    return role.status === "pending" ? `${spots} ተይዟል · ክፍያ በመጠባበቅ ላይ` : `${spots} ተይዟል`;
  },
  empty: {
    title: "እስካሁን ዝግጅት የለም",
    body: "ቦታ ሲይዙ ወይም ዝግጅት ሲያዘጋጁ እዚህ ይታያል።",
    browse: "ዝግጅት ይፈልጉ",
    host: "ዝግጅት ያዘጋጁ",
  },
  pastEnd: {
    title: (page: number) => `በገጽ ${page} ላይ ምንም የለም`,
    body: "ዝርዝርዎ አሁን ከዚያ ያነሰ ነው።",
    firstPage: "ወደ መጀመሪያው ገጽ ይመለሱ",
  },
  error: {
    title: "ዝግጅቶችዎ አልተጫኑም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ለቡድናችን ተነግሯል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
});
