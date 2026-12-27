import { eventNotes, events as eventsTable } from "@/lib/db/schema";
import { GROUPS, type GroupKey } from "@/lib/db/seeds/groups";
import { partnerId, spaceId, type PartnerKey, type SpaceKey } from "@/lib/db/seeds/partners";
import { PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, minutesFrom, onDay, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import { EVENT_KINDS, type EventKindName } from "@/lib/events/categories";
import type { EventPayment } from "@/lib/events/payment";
import type { EventVisibility } from "@/lib/events/visibility";
import type { ReviewFlag } from "@/lib/review/rules";

const PLACES = {
  meskel: { venue: "Meskel Square", area: "Kirkos", latitude: 9.0105, longitude: 38.7612 },
  friendship: { venue: "Friendship Park", area: "Arada", latitude: 9.0245, longitude: 38.7637 },
  bole: { venue: "Bole community pitch", area: "Bole", latitude: 8.9935, longitude: 38.7861 },
  entoto: { venue: "Entoto Park gate", area: "Gullele", latitude: 9.0836, longitude: 38.7618 },
  piassa: { venue: "Piassa hall", area: "Piassa", latitude: 9.0354, longitude: 38.7525 },
  sarbet: { venue: "Sarbet meeting hall", area: "Sarbet", latitude: 8.9967, longitude: 38.7351 },
} as const;
type PlaceKey = keyof typeof PLACES;

type SeedEvent = {
  title: string;
  kind: EventKindName | "Pitch booking";
  place: PlaceKey;
  /** For a partner's event, its owner. */
  host: PersonKey;
  partner?: PartnerKey;
  /** Which of the partner's pitches it is on. */
  space?: SpaceKey;
  /** The whole pitch booked by one guest (MED-61). */
  rental?: true;
  /** Public unless a partner hides it. */
  visibility?: EventVisibility;
  /** Paid online unless a partner takes the money itself. */
  payment?: EventPayment;
  /** Days from today (past when negative) and the hour in UTC; or "now" for one that has just begun. */
  when: readonly [days: number, hour: number] | "now";
  minutes: number;
  priceSantim: number;
  capacity: number;
  group?: GroupKey;
  membersOnly?: true;
  cancelled?: true;
  salesPaused?: true;
  /** Its host was banned and then deleted their account; `host` only says who it was made as. */
  bannedHostLeft?: true;
  /** Why a red flag sent it to an admin; `held` while no admin has cleared it. */
  review?: { flags: readonly ReviewFlag[]; held: boolean };
};

/** Events with a story. Bookings, payouts and the rest point at them by key. */
export const EVENTS = {
  // Coming up
  sunriseRun: { title: "Sunrise group run", kind: "Group run", place: "entoto", host: "selam", when: [2, 3], minutes: 75, priceSantim: 0, capacity: 60, group: "runners" },
  parkYoga: { title: "Morning yoga in the park", kind: "Yoga", place: "friendship", host: "selam", when: [3, 5], minutes: 60, priceSantim: 25_000, capacity: 20 },
  openMic: { title: "Open mic night", kind: "Open mic", place: "piassa", host: "selam", when: [4, 16], minutes: 150, priceSantim: 0, capacity: 6 },
  membersGame: { title: "Thursday pickup game", kind: "Pickup game", place: "bole", host: "hanna", when: [5, 15], minutes: 90, priceSantim: 10_000, capacity: 14, group: "football", membersOnly: true },
  danceWorkshop: { title: "Eskista dance workshop", kind: "Workshop", place: "sarbet", host: "hanna", when: [6, 11], minutes: 120, priceSantim: 40_000, capacity: 30, review: { flags: ["many-paid-events"], held: false } },
  cancelledConcert: { title: "Rooftop acoustic concert", kind: "Concert", place: "piassa", host: "selam", when: [7, 17], minutes: 180, priceSantim: 60_000, capacity: 80, cancelled: true },
  reportedHike: { title: "Weekend waterfall hike", kind: "Hike", place: "entoto", host: "hanna", when: [8, 4], minutes: 300, priceSantim: 35_000, capacity: 25, salesPaused: true },
  heldConference: { title: "Founders conference", kind: "Conference", place: "sarbet", host: "hanna", when: [12, 6], minutes: 480, priceSantim: 250_000, capacity: 100, review: { flags: ["new-account-high-price", "shared-payout-account", "changed-after-sales"], held: true } },
  bannedHostLeft: { title: "Rooftop meetup", kind: "Meetup", place: "bole", host: "robel", when: [12, 18], minutes: 240, priceSantim: 0, capacity: 90, bannedHostLeft: true },
  bannedRace: { title: "City night race", kind: "Race", place: "meskel", host: "robel", when: [9, 17], minutes: 120, priceSantim: 50_000, capacity: 200 },
  // Run by partners (partners.ts), in their calendars
  arenaLeague: { title: "Office league night", kind: "5-a-side", place: "bole", host: "tigist", partner: "arena", space: "far", visibility: "private", when: [1, 16], minutes: 90, priceSantim: 0, capacity: 14 },
  arenaTraining: { title: "Under-15 training", kind: "Training", place: "bole", host: "tigist", partner: "arena", space: "near", visibility: "link", when: [2, 13], minutes: 90, priceSantim: 0, capacity: 24 },
  arenaPickup: { title: "Friday pickup night", kind: "Pickup game", place: "bole", host: "tigist", partner: "arena", space: "far", visibility: "link", payment: "direct", when: [4, 17], minutes: 90, priceSantim: 15_000, capacity: 20 },
  arenaPast: { title: "Weekend futsal cup", kind: "Tournament", place: "bole", host: "tigist", partner: "arena", space: "near", when: [-3, 8], minutes: 240, priceSantim: 0, capacity: 40 },
  // Pitches booked whole by one guest
  rentalDue: { title: "Pitch booking", kind: "Pitch booking", place: "bole", host: "tigist", partner: "arena", space: "near", rental: true, visibility: "private", payment: "direct", when: [0, 11], minutes: 120, priceSantim: 300_000, capacity: 1 },
  rentalPaid: { title: "Pitch booking", kind: "Pitch booking", place: "bole", host: "tigist", partner: "arena", space: "far", rental: true, visibility: "private", payment: "direct", when: [0, 16], minutes: 60, priceSantim: 120_000, capacity: 1 },
  rentalFree: { title: "Pitch booking", kind: "Pitch booking", place: "bole", host: "tigist", partner: "arena", space: "near", rental: true, visibility: "private", when: [1, 13], minutes: 60, priceSantim: 0, capacity: 1 },
  rentalPast: { title: "Pitch booking", kind: "Pitch booking", place: "bole", host: "tigist", partner: "arena", space: "far", rental: true, visibility: "private", payment: "direct", when: [-2, 17], minutes: 90, priceSantim: 180_000, capacity: 1 },
  rentalCancelled: { title: "Pitch booking", kind: "Pitch booking", place: "bole", host: "tigist", partner: "arena", space: "far", rental: true, visibility: "private", payment: "direct", when: [2, 15], minutes: 60, priceSantim: 120_000, capacity: 1, cancelled: true },
  pausedFutsal: { title: "Evening futsal", kind: "5-a-side", place: "sarbet", host: "bereket", partner: "paused", when: [3, 17], minutes: 60, priceSantim: 0, capacity: 12 },
  // On right now, for checking guests in
  liveTournament: { title: "5-a-side tournament", kind: "Tournament", place: "bole", host: "selam", when: "now", minutes: 180, priceSantim: 15_000, capacity: 40 },
  // Over, each with a different payout (payouts.ts)
  payoutDue: { title: "Table tennis meetup", kind: "Meetup", place: "sarbet", host: "hanna", when: [-4, 13], minutes: 120, priceSantim: 12_000, capacity: 20 },
  payoutSending: { title: "Chess and coffee", kind: "Games night", place: "piassa", host: "hanna", when: [-8, 14], minutes: 150, priceSantim: 10_000, capacity: 24 },
  payoutPaid: { title: "Lake cycling day", kind: "Cycling", place: "meskel", host: "hanna", when: [-15, 4], minutes: 360, priceSantim: 45_000, capacity: 18 },
  payoutFailed: { title: "Photography talk", kind: "Talk", place: "sarbet", host: "hanna", when: [-11, 15], minutes: 90, priceSantim: 20_000, capacity: 40 },
  payoutCancelled: { title: "Outdoor bootcamp", kind: "Bootcamp", place: "friendship", host: "hanna", when: [-6, 5], minutes: 60, priceSantim: 18_000, capacity: 25, cancelled: true },
  payoutFewCheckIns: { title: "Meditation evening", kind: "Meditation", place: "friendship", host: "hanna", when: [-5, 16], minutes: 60, priceSantim: 15_000, capacity: 20 },
  payoutReported: { title: "Volleyball open court", kind: "Volleyball", place: "bole", host: "hanna", when: [-5, 13], minutes: 120, priceSantim: 14_000, capacity: 24 },
  payoutInReview: { title: "Marathon training talk", kind: "Talk", place: "meskel", host: "hanna", when: [-7, 14], minutes: 90, priceSantim: 110_000, capacity: 30, review: { flags: ["changed-after-sales"], held: true } },
  payoutHostBanned: { title: "Beginner tennis clinic", kind: "Tennis", place: "bole", host: "robel", when: [-9, 6], minutes: 120, priceSantim: 30_000, capacity: 12 },
} as const satisfies Record<string, SeedEvent>;

export type EventKey = keyof typeof EVENTS;

export function eventId(key: EventKey): string {
  return seedId(`event:${key}`);
}

export function startOf(key: EventKey, now: Date): Date {
  const { when }: SeedEvent = EVENTS[key];
  return when === "now" ? minutesFrom(now, -30) : onDay(now, when[0], when[1]);
}

function storyRow(key: EventKey, now: Date) {
  const event: SeedEvent = EVENTS[key];
  const startsAt = startOf(key, now);
  return {
    id: eventId(key),
    title: event.title,
    kind: event.kind,
    ...PLACES[event.place],
    startsAt,
    durationMinutes: event.minutes,
    priceSantim: event.priceSantim,
    capacity: event.capacity,
    organizerId: event.bannedHostLeft ? "seed-deleted-host" : PEOPLE[event.host].id,
    organizationId: event.partner ? partnerId(event.partner) : null,
    spaceId: event.space ? spaceId(event.space) : null,
    isRental: event.rental ?? false,
    visibility: event.visibility ?? "public",
    payment: event.payment ?? "online",
    createdAt: daysFrom(startsAt, -20),
    groupId: event.group ? GROUPS[event.group].id : null,
    membersOnly: event.membersOnly ?? false,
    cancelledAt: event.cancelled ? daysFrom(startsAt, -10) : null,
    salesPausedAt: event.salesPaused ? daysFrom(now, -1) : null,
    reviewHeldAt: event.review?.held ? daysFrom(startsAt, -19) : null,
    bannedHostLeftAt: event.bannedHostLeft ? daysFrom(now, -2) : null,
    reviewFlags: [...(event.review?.flags ?? [])],
  };
}

/** What Bole Sports Arena's team wrote down about its events (MED-57). */
const NOTES: { event: EventKey; by: PersonKey; body: string }[] = [
  { event: "arenaLeague", by: "samuel", body: "Kebede's office pays at the end of the month.\nThey want the far pitch." },
  { event: "arenaPast", by: "tigist", body: "The floodlights on the near pitch went out at half time. Ask the electrician before the next cup." },
];

/** One plain upcoming event of every type, so each filter finds something and lists fill several pages. */
function plainRows(now: Date) {
  const places = Object.values(PLACES);
  return EVENT_KINDS.map((kind, index) => {
    const place = places[index % places.length];
    return {
      id: seedId(`event:plain:${kind}`),
      title: `${kind} in ${place.area}`,
      kind,
      venue: place.venue,
      area: place.area,
      // Spread a little, so pins at the same place don't cover each other.
      latitude: place.latitude + ((index % 5) - 2) * 0.002,
      longitude: place.longitude + ((index % 7) - 3) * 0.002,
      startsAt: onDay(now, 1 + (index % 28), 4 + (index % 14)),
      durationMinutes: 60 + (index % 4) * 30,
      priceSantim: (index % 3) * 10_000,
      capacity: 10 + (index % 6) * 10,
      organizerId: PEOPLE.selam.id,
    };
  });
}

export const events: SeedArea = {
  name: "events",
  async clear(db) {
    // Bookings, notes, reports, messages and notifications about them go with them.
    await db.delete(eventsTable).where(isSeeded(eventsTable.id));
  },
  async fill(db, now) {
    await db.insert(eventsTable).values((Object.keys(EVENTS) as EventKey[]).map((key) => storyRow(key, now)));
    await db.insert(eventsTable).values(plainRows(now));
    await db.insert(eventNotes).values(NOTES.map(({ event, by, body }) => ({ eventId: eventId(event), body, updatedBy: PEOPLE[by].id, updatedAt: daysFrom(now, -1) })));
  },
};
