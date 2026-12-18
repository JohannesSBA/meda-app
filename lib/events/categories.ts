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
