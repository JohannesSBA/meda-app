import { defineCopies } from "@/lib/i18n/copy";

/** Words on the "Your events" page, in one place so they can be translated later. */
const en = {
  metaTitle: "Your events · Meda",
  title: "Your events",
  upcoming: "Coming up",
  finished: "Finished",
  loading: "Loading your events",
  /** The person's part in an event, at the end of its row. */
  part: {
    hosting: "Hosting",
    spots: (spots: number) => (spots === 1 ? "1 spot" : `${spots} spots`),
    toPay: "To pay",
    cancelled: "Cancelled",
  },
  empty: {
    title: "Your next one is out there",
    body: "Find something to join, or bring people together yourself.",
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
  upcoming: "የሚመጡ",
  finished: "ያለፉ",
  loading: "ዝግጅቶችዎ እየተጫኑ ነው",
  part: {
    hosting: "እርስዎ ያዘጋጁት",
    spots: (spots: number) => (spots === 1 ? "1 ቦታ" : `${spots} ቦታዎች`),
    toPay: "ያልተከፈለ",
    cancelled: "ተሰርዟል",
  },
  empty: {
    title: "ቀጣዩ ዝግጅትዎ እየጠበቀዎት ነው",
    body: "የሚቀላቀሉትን ይፈልጉ፤ ወይም ሰዎችን እርስዎ ያገናኙ።",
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
