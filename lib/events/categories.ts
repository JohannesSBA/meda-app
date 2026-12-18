import type { Locale } from "@/lib/i18n/locales";

/**
 * What kinds of event Meda knows (issue #47). Meda started with football, but an event is an
 * event: a run club, a yoga class and a concert use the same pages. Each category lists its types;
 * the type is what an event stores (`events.kind`), and its category is looked up here.
 *
 * Adding a category or a type is a change to this list only. Type names must be unique across
 * categories, because the type alone says which category an event is in.
 */
export const EVENT_CATEGORIES = [
  { id: "football", label: "Football", kinds: ["5-a-side", "7-a-side", "11-a-side", "Pickup game", "Training", "Tournament"] },
  { id: "running", label: "Running", kinds: ["Group run", "Long run", "Race", "Track session"] },
  { id: "wellness", label: "Fitness and wellness", kinds: ["Yoga", "Fitness class", "Bootcamp", "Meditation", "Hike"] },
  { id: "sports", label: "Other sports", kinds: ["Basketball", "Volleyball", "Tennis", "Cycling"] },
  { id: "social", label: "Social", kinds: ["Meetup", "Games night", "Book club"] },
  { id: "culture", label: "Music and culture", kinds: ["Concert", "Open mic", "Exhibition"] },
  { id: "learning", label: "Talks and learning", kinds: ["Talk", "Workshop", "Conference"] },
  { id: "other", label: "Something else", kinds: ["Other"] },
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export type EventCategoryId = EventCategory["id"];
export type EventKindName = EventCategory["kinds"][number];

/** Every type an event can have, in the order the form lists them. */
export const EVENT_KINDS: readonly EventKindName[] = EVENT_CATEGORIES.flatMap((category) => category.kinds);

export function isEventKind(value: string): value is EventKindName {
  return (EVENT_KINDS as readonly string[]).includes(value);
}

/**
 * The category an event's type belongs to. Types no longer offered (rows from before this list
 * changed) fall into "Something else" instead of failing.
 */
export function categoryOf(kind: string): EventCategory {
  return EVENT_CATEGORIES.find((category) => (category.kinds as readonly string[]).includes(kind)) ?? EVENT_CATEGORIES[EVENT_CATEGORIES.length - 1];
}

/**
 * Amharic names for each category and type. Events store the English type, so this is display
 * only; the Record types make a new category or type fail to compile until it has a name here.
 * Draft wording, for a native speaker to check.
 */
const CATEGORY_NAMES_AM: Record<EventCategoryId, string> = {
  football: "እግር ኳስ",
  running: "ሩጫ",
  wellness: "የአካል ብቃት እና ጤና",
  sports: "ሌሎች ስፖርቶች",
  social: "ማኅበራዊ",
  culture: "ሙዚቃ እና ባህል",
  learning: "ንግግሮች እና ትምህርት",
  other: "ሌላ ነገር",
};

const KIND_NAMES_AM: Record<EventKindName, string> = {
  "5-a-side": "5 ለ 5",
  "7-a-side": "7 ለ 7",
  "11-a-side": "11 ለ 11",
  "Pickup game": "ክፍት ጨዋታ",
  Training: "ልምምድ",
  Tournament: "ውድድር",
  "Group run": "የቡድን ሩጫ",
  "Long run": "ረጅም ሩጫ",
  Race: "የሩጫ ውድድር",
  "Track session": "የትራክ ልምምድ",
  Yoga: "ዮጋ",
  "Fitness class": "የአካል ብቃት ክፍል",
  Bootcamp: "ቡትካምፕ",
  Meditation: "ሜዲቴሽን",
  Hike: "የእግር ጉዞ",
  Basketball: "ቅርጫት ኳስ",
  Volleyball: "መረብ ኳስ",
  Tennis: "ቴኒስ",
  Cycling: "ብስክሌት",
  Meetup: "ስብሰባ",
  "Games night": "የጨዋታ ምሽት",
  "Book club": "የመጽሐፍ ክበብ",
  Concert: "ኮንሰርት",
  "Open mic": "ክፍት መድረክ",
  Exhibition: "ኤግዚቢሽን",
  Talk: "ንግግር",
  Workshop: "ዎርክሾፕ",
  Conference: "ጉባኤ",
  Other: "ሌላ",
};

/** A category's name in the reader's language. */
export function categoryName(category: EventCategory, locale: Locale): string {
  return locale === "am" ? CATEGORY_NAMES_AM[category.id] : category.label;
}

/** An event type's name in the reader's language. Types no longer offered show as stored. */
export function kindName(kind: string, locale: Locale): string {
  if (locale === "en" || !isEventKind(kind)) return kind;
  return KIND_NAMES_AM[kind];
}

/**
 * The types whose translated name contains `word`, so a search for the name a reader sees
 * ("ዮጋ") finds events stored under the English type ("Yoga"). English names are matched in SQL.
 */
export function kindsNamed(word: string): EventKindName[] {
  const wanted = word.toLocaleLowerCase();
  if (!wanted) return [];
  return EVENT_KINDS.filter((kind) => KIND_NAMES_AM[kind].toLocaleLowerCase().includes(wanted));
}
