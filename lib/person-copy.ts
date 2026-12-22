import { defineCopies } from "@/lib/i18n/copy";

/** Words on a host's public profile, in English. The record's labels are the host card's (lib/event-page-copy.ts). */
const person_copy_en = {
  metaTitle: (name: string) => `${name} · Meda`,
  loading: "Loading profile",
  views: { label: "Show events", upcoming: "Upcoming", past: "Past" },
  noUpcoming: "No upcoming events right now.",
  noPast: "No finished events yet.",
  yours: "This is how other people see you.",
  edit: "Go to your profile",
  notFound: {
    title: "We can't show this profile",
    body: "The link may be wrong, or this person has no public events.",
    browse: "Find an event",
  },
  error: {
    title: "This profile didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const PERSON_COPY = defineCopies(person_copy_en, {
  metaTitle: (name: string) => `${name} · Meda`,
  loading: "መገለጫው እየተጫነ ነው",
  views: { label: "ዝግጅቶችን አሳይ", upcoming: "የሚመጡ", past: "ያለፉ" },
  noUpcoming: "በአሁኑ ጊዜ የሚመጣ ዝግጅት የለም።",
  noPast: "እስካሁን የተጠናቀቀ ዝግጅት የለም።",
  yours: "ሌሎች ሰዎች እርስዎን የሚያዩት እንዲህ ነው።",
  edit: "ወደ መገለጫዎ ይሂዱ",
  notFound: {
    title: "ይህን መገለጫ ማሳየት አንችልም",
    body: "ሊንኩ የተሳሳተ ሊሆን ይችላል፤ ወይም ይህ ሰው ለሁሉም ክፍት የሆነ ዝግጅት የለውም።",
    browse: "ዝግጅት ይፈልጉ",
  },
  error: {
    title: "መገለጫው አልተጫነም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ተነግሮናልም። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
});
