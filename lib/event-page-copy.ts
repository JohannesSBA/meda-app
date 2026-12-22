import { formatEtb } from "@/lib/format";
import { defineCopies } from "@/lib/i18n/copy";

/** Words on an event's own page, in one place so they can be translated later. */
const event_page_copy_en = {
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
  unknownHost: "A Meda host",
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
  hostMessages: "From the host",
  hostCard: {
    heading: "Your host",
    onMedaSince: (monthYear: string) => `On Meda since ${monthYear}`,
    eventsHosted: "Events hosted",
    guestsCheckedIn: "Guests checked in",
    newHost: "New on Meda: this host has no finished events yet.",
    groupOf: (group: string) => `Hosting for ${group}`,
    seeGroup: "See the group",
  },
  actions: {
    signInToBook: "Sign in to book",
    hosting: "You're hosting this event.",
    hostInReview: "Meda is checking this event before it goes live. It isn't listed and can't take bookings yet. You'll get a notification when it's live.",
    inReview: "Meda is checking this event before it takes bookings. Check back soon.",
    yourEvents: "See your events",
    checkIn: "Check people in",
    manage: "Manage event",
    cancelled: "This event was cancelled.",
    finished: "This event has finished.",
    started: "This event has started, so booking is closed.",
    full: "This event is full.",
    private: "This event is private, so it can't be booked on Meda.",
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

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const EVENT_PAGE_COPY = defineCopies(event_page_copy_en, {
  metaTitle: (title: string) => `${title} · Meda`,
  notFound: {
    title: "ያንን ዝግጅት ማግኘት አልቻልንም",
    body: "ተሰርዞ ሊሆን ይችላል፤ ወይም ሊንኩ ትክክል አይደለም።",
    browse: "የሚመጡ ዝግጅቶችን ይመልከቱ",
  },
  loading: "ዝግጅቱ እየተጫነ ነው",
  back: "ሁሉም ዝግጅቶች",
  when: "መቼ",
  where: "የት",
  price: "ዋጋ",
  spots: "ቦታዎች",
  unknownHost: "የMeda አዘጋጅ",
  membersOnlyGame: (group: string) => `${group} (ለአባላት ብቻ)`,
  pricePerSpot: (santim: number) => (santim === 0 ? "ነጻ" : `በአንድ ቦታ ${formatEtb(santim, "am")}`),
  spotsLeft: (left: number, capacity: number) =>
    left === 0 ? `ሞልቷል · ${capacity}ቱም ተይዘዋል` : `ከ${capacity} ${left} ቀርተዋል`,
  minutes: (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} ደቂቃ`;
    return rest === 0 ? `${hours} ሰዓት` : `${hours} ሰዓት ${rest} ደቂቃ`;
  },
  mapTitle: (venue: string) => `የ${venue} ካርታ`,
  directions: "አቅጣጫ",
  hostMessages: "ከአዘጋጁ",
  hostCard: {
    heading: "አዘጋጅዎ",
    onMedaSince: (monthYear: string) => `ከ${monthYear} ጀምሮ በMeda`,
    eventsHosted: "ያዘጋጃቸው ዝግጅቶች",
    guestsCheckedIn: "የገቡ እንግዶች",
    newHost: "በMeda አዲስ፦ ይህ አዘጋጅ እስካሁን የተጠናቀቀ ዝግጅት የለውም።",
    groupOf: (group: string) => `ለ${group} የሚያዘጋጅ`,
    seeGroup: "ቡድኑን ይመልከቱ",
  },
  actions: {
    signInToBook: "ቦታ ለመያዝ ይግቡ",
    hosting: "ይህን ዝግጅት እርስዎ ያዘጋጁታል።",
    hostInReview: "Meda ይህን ዝግጅት ይፋ ከማድረጉ በፊት እያጣራ ነው። እስካሁን በዝርዝሩ ላይ አይታይም፤ ቦታም ማስያዝ አይቻልም። ይፋ ሲሆን ማሳወቂያ ይደርስዎታል።",
    inReview: "Meda ይህን ዝግጅት ቦታ ማስያዝ ከመጀመሩ በፊት እያጣራ ነው። ትንሽ ቆይተው ይመለሱ።",
    yourEvents: "ዝግጅቶችዎን ይመልከቱ",
    checkIn: "ተሳታፊዎችን ያስገቡ",
    manage: "ዝግጅቱን ያስተዳድሩ",
    cancelled: "ይህ ዝግጅት ተሰርዟል።",
    finished: "ይህ ዝግጅት አልቋል።",
    started: "ይህ ዝግጅት ጀምሯል፤ ቦታ ማስያዝ ተዘግቷል።",
    full: "ይህ ዝግጅት ሞልቷል።",
    private: "ይህ ዝግጅት የግል ስለሆነ በMeda ላይ ቦታ መያዝ አይቻልም።",
  },
  error: {
    title: "ይህ ዝግጅት አልተጫነም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ለቡድናችን ተነግሯል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
  share: {
    description: (when: string, place: string) => `${when} · ${place}`,
  },
});
