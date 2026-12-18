import { defineCopies } from "@/lib/i18n/copy";
/** Words on the event search results page, in one place so they can be translated later. */
const event_search_copy_en = {
  metaTitle: "Events · Meda",
  allTitle: "Upcoming events",
  resultsTitle: (query: string) => `Events matching “${query}”`,
  matchHint: "Searches event names, types, venues and areas.",
  resultsLabel: "Events",
  loading: "Loading events",
  empty: {
    title: (query: string) => `No upcoming events match “${query}”`,
    body: "Check the spelling, or try a venue, an area such as Bole, or a type of event.",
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

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const EVENT_SEARCH_COPY = defineCopies(event_search_copy_en, {
  metaTitle: "ዝግጅቶች · Meda",
  allTitle: "የሚመጡ ዝግጅቶች",
  resultsTitle: (query: string) => `ከ“${query}” ጋር የሚዛመዱ ዝግጅቶች`,
  matchHint: "የዝግጅት ስሞችን፣ ዓይነቶችን፣ ቦታዎችን እና አካባቢዎችን ይፈልጋል።",
  resultsLabel: "ዝግጅቶች",
  loading: "ዝግጅቶች እየተጫኑ ነው",
  empty: {
    title: (query: string) => `ከ“${query}” ጋር የሚዛመድ የሚመጣ ዝግጅት የለም`,
    body: "አጻጻፉን ያረጋግጡ፤ ወይም ቦታ፣ እንደ ቦሌ ያለ አካባቢ ወይም የዝግጅት ዓይነት ይሞክሩ።",
    showAll: "ሁሉንም የሚመጡ ዝግጅቶች ይመልከቱ",
  },
  pastEnd: {
    title: (page: number) => `በገጽ ${page} ላይ ምንም የለም`,
    body: "ውጤቶቹ አሁን ከዚያ ያነሱ ናቸው። ዝግጅቶች አልቀው ወይም ተሰርዘው ሊሆን ይችላል።",
    firstPage: "ወደ መጀመሪያው ገጽ ይመለሱ",
  },
  noEvents: {
    title: "እስካሁን የሚመጣ ዝግጅት የለም",
    body: "አንድ ሰው ዝግጅት እንደፈጠረ እዚህ ይታያል።",
  },
  views: { label: "ዝግጅቶችን አሳይ በ", list: "ዝርዝር", map: "ካርታ" },
  map: {
    title: "ዝግጅቶች በካርታ ላይ",
    hint: "በሚመለከቱት አካባቢ ያሉ የሚመጡ ዝግጅቶች። ተጨማሪ ለማየት ካርታውን ያንቀሳቅሱ።",
    label: "የሚመጡ ዝግጅቶች ካርታ",
    nearMe: "በአቅራቢያዬ",
    locating: "እርስዎን በመፈለግ ላይ…",
    locationFailed: "አካባቢዎን ማግኘት አልቻልንም፤ ካርታው አዲስ አበባ ላይ ይቆያል።",
    loading: "ዝግጅቶች እየተጫኑ ነው…",
    failed: "ለዚህ አካባቢ ዝግጅቶች አልተጫኑም። እንደገና ለመሞከር ካርታውን ያንቀሳቅሱ።",
    count: (shown: number, truncated: boolean) =>
      shown === 0 ? "እዚህ የሚመጣ ዝግጅት የለም። ካርታውን ያሳንሱ ወይም ያንቀሳቅሱ።" : truncated ? `እዚህ ያሉትን የመጀመሪያዎቹን ${shown} ዝግጅቶች እያሳየን ነው። ቀሪዎቹን ለማየት ያጉሉ።` : shown === 1 ? "እዚህ 1 ዝግጅት አለ።" : `እዚህ ${shown} ዝግጅቶች አሉ።`,
    tooWide: "ዝግጅቶችን ለማየት ያጉሉ።",
    spotsLeft: (left: number) => (left === 0 ? "ሞልቷል" : left === 1 ? "1 ቦታ ቀርቷል" : `${left} ቦታዎች ቀርተዋል`),
    open: "ዝግጅቱን ክፈት",
  },
  error: {
    title: "ዝግጅቶች አልተጫኑም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ለቡድናችን ተነግሯል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
});
