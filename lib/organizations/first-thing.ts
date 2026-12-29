import { may, type Access } from "@/lib/organizations/rules";
import { missingForBooking, rentsPitches, type Setup } from "@/lib/organizations/setup-rules";
import { newMoneyPath, PARTNER_ROUTES, partnerSettingPath } from "@/lib/routes";

/** What a workspace screen says while there has never been anything on it (MED-83), and the one thing to start with. Pure. */

export type FirstScreen = "calendar" | "events" | "bookings" | "guests" | "money" | "reports";

/** What the partner has had so far. `done` counts a pitch booking as an event, `hasOwnEvent` doesn't. */
export type StartedFacts = Pick<Setup, "offers" | "done"> & { hasOwnEvent: boolean; hasBooking: boolean; hasMoney: boolean };

export const START_LINKS = {
  "book-pitch": PARTNER_ROUTES.newBooking,
  "add-event": PARTNER_ROUTES.newEvent,
  "open-events": PARTNER_ROUTES.events,
  "add-pitch": partnerSettingPath("pitches"),
  "set-place": partnerSettingPath("place"),
  "write-expense": newMoneyPath("expense"),
} as const;
export type Start = keyof typeof START_LINKS;

/** `waitsFor` is what only the owner can add, when that is in the way. */
export type FirstThing = { screen: FirstScreen; start: Start | null; waitsFor: "pitches" | "place" | null };

function isEmpty(screen: FirstScreen, { done, hasOwnEvent, hasBooking, hasMoney }: StartedFacts): boolean {
  return {
    calendar: !done.includes("first"),
    events: !hasOwnEvent,
    bookings: !hasBooking,
    guests: !hasBooking,
    money: !hasMoney,
    // How full the pitches are and the busy hours come from events nobody booked too.
    reports: !done.includes("first") && !hasMoney,
  }[screen];
}

/** How bookings begin: with a pitch, or for a partner without any with an event. */
function startBookings(screen: FirstScreen, facts: StartedFacts, access: Access): Omit<FirstThing, "screen"> {
  const missing = missingForBooking(facts.done).at(0) ?? null;
  if (rentsPitches(facts)) {
    if (!missing) return { start: "book-pitch", waitsFor: null };
    if (may(access, "manageVenue")) return { start: missing === "pitches" ? "add-pitch" : "set-place", waitsFor: null };
    return { start: may(access, "runEvents") ? "add-event" : null, waitsFor: missing };
  }
  if (facts.hasOwnEvent && screen !== "calendar") return { start: "open-events", waitsFor: null };
  return { start: may(access, "runEvents") ? "add-event" : null, waitsFor: null };
}

/** Null once there was something, however long ago: a quiet month or a search without a match says so itself. */
export function firstThing(screen: FirstScreen, facts: StartedFacts, access: Access, isPaused: boolean): FirstThing | null {
  if (!isEmpty(screen, facts)) return null;
  // Money is written down while the partner is paused too.
  if (screen === "money" || !may(access, "takeBookings")) return { screen, start: may(access, "recordMoney") ? "write-expense" : null, waitsFor: null };
  if (isPaused) return { screen, start: null, waitsFor: null };
  if (screen === "events") return { screen, start: may(access, "runEvents") ? "add-event" : null, waitsFor: null };
  return { screen, ...startBookings(screen, facts, access) };
}
