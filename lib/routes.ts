import type { MoneyKind } from "@/lib/money/rules";
// Relative, not "@/": next.config.ts imports this file, and its loader doesn't resolve the alias.
import { LEGAL_SLUGS, type LegalSlug } from "./legal/types";
import type { SetupStep } from "./organizations/setup-rules";

/**
 * Paths of the screens a signed-in person moves between. Client components import this,
 * so it must stay free of server-only code. `proxy.ts` keeps its own literal matcher
 * (Next reads it statically); `tests/routes.tests/proxy.test.ts` checks the two agree.
 */
export const SIGNED_IN_ROUTES = {
  dashboard: "/dashboard",
  /** Built in issue #14. */
  myEvents: "/my-events",
  /** Built in issue #15. */
  myGroups: "/my-groups",
  /** Built in issue #16. */
  profile: "/profile",
  /** Built in issue #17. */
  settings: "/settings",
  /** Built in issue #19. */
  notifications: "/notifications",
  /** The "Host an event" form (issue #26). The event pages beside it are public. */
  newEvent: "/events/new",
  /** A guest's tickets, one page each under it (issue #31). */
  tickets: "/tickets",
  /** Group invite links, one per group (issue #34). Needs an account, so joining knows who joins. */
  join: "/join",
  /** Where partner accounts work instead of the pages above (MED-18). */
  partner: "/partner",
  /** Turning the second sign-in step on and off (MED-44). The code page above it is for people still signing in. */
  setUpSecondStep: "/auth/second-step/set-up",
} as const;

/** The partner workspace's screens (MED-18). All need an account in a partner. */
export const PARTNER_ROUTES = {
  calendar: SIGNED_IN_ROUTES.partner,
  events: `${SIGNED_IN_ROUTES.partner}/events`,
  newEvent: `${SIGNED_IN_ROUTES.partner}/events/new`,
  /** Downloads the events the list shows. Takes the same params as the list (MED-57). */
  exportEvents: `${SIGNED_IN_ROUTES.partner}/events/export`,
  bookings: `${SIGNED_IN_ROUTES.partner}/bookings`,
  /** Books a whole pitch for one guest (MED-61). */
  newBooking: `${SIGNED_IN_ROUTES.partner}/bookings/new`,
  guests: `${SIGNED_IN_ROUTES.partner}/guests`,
  /** What the partner earned and spent, for its owner (MED-62). */
  money: `${SIGNED_IN_ROUTES.partner}/money`,
  /** What was booked, paid and played, for its owner (MED-63). */
  reports: `${SIGNED_IN_ROUTES.partner}/reports`,
  /** Downloads one table of the report. Takes the same params, and `what` (MED-63). */
  exportReport: `${SIGNED_IN_ROUTES.partner}/reports/export`,
  settings: `${SIGNED_IN_ROUTES.partner}/settings`,
  notifications: `${SIGNED_IN_ROUTES.partner}/notifications`,
  /** Setting up a new partner (MED-76). Opens the first step still to do. */
  setup: `${SIGNED_IN_ROUTES.partner}/setup`,
  /** What someone on the staff can do, shown when they join (MED-82). */
  welcome: `${SIGNED_IN_ROUTES.partner}/welcome`,
} as const;

/** One step of setting up a new partner. */
export function partnerSetupPath(step: SetupStep): string {
  return `${PARTNER_ROUTES.setup}/${step}`;
}

/** In place of a pitch's id: the form for a new one. */
export const NEW_PITCH = "new";

/** The pitches step of the setup wizard with one pitch's form open, or an empty one (MED-77). */
export function partnerSetupPitchPath(pitch: string): string {
  return `${partnerSetupPath("pitches")}?${new URLSearchParams({ pitch })}`;
}

/** The team step of the setup wizard with the invite form open (MED-79). */
export const PARTNER_SETUP_INVITE = `${partnerSetupPath("team")}?invite=yes`;

/** What a partner can start its calendar with. */
export const FIRST_THINGS = ["booking", "event"] as const;
export type FirstThing = (typeof FIRST_THINGS)[number];

/** The last step of the setup wizard with one of the two forms open, for a partner that does both (MED-80). */
export function partnerSetupFirstPath(thing: FirstThing): string {
  return `${partnerSetupPath("first")}?${new URLSearchParams({ add: thing })}`;
}

/** The calendar right after setting up, on `day` when something was added there. It says that setup is done (MED-80). */
export function setupDonePath(day?: string): string {
  return `${PARTNER_ROUTES.calendar}?${new URLSearchParams({ ...(day ? { day } : {}), setup: "done" })}`;
}

/** One event in the workspace: its bookings, and everything to change it. */
export function partnerEventPath(eventId: string): string {
  return `${PARTNER_ROUTES.events}/${encodeURIComponent(eventId)}`;
}

/** The settings of a partner's venue, for its owner. Each is the end of its address (MED-84). */
export const VENUE_SETTINGS = ["pitches", "place", "team", "deal", "payouts"] as const;
export type VenueSetting = (typeof VENUE_SETTINGS)[number];

/** The settings of someone's own account that have a page of their own in the workspace. The second sign-in step has one already. */
export const ACCOUNT_SETTINGS = ["name", "email", "password", "devices", "language", "notifications", "delete"] as const;
export type AccountSetting = (typeof ACCOUNT_SETTINGS)[number];

/** One setting in the workspace. */
export function partnerSettingPath(setting: VenueSetting | AccountSetting): string {
  return `${PARTNER_ROUTES.settings}/${setting}`;
}

/** A pitch's rate, opening hours and closures, for the owner (MED-60). */
export function partnerPitchPath(spaceId: string): string {
  return `${partnerSettingPath("pitches")}/${encodeURIComponent(spaceId)}`;
}

/** The form that books a pitch, from a free hour of a day. `minutes` only when an hour doesn't fit. */
export function bookPitchPath({ spaceId, day, time, minutes }: { spaceId?: string | null; day?: string; time?: string; minutes?: number }): string {
  const params = new URLSearchParams(Object.entries({ pitch: spaceId, day, time, minutes }).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])));
  return params.size > 0 ? `${PARTNER_ROUTES.newBooking}?${params}` : PARTNER_ROUTES.newBooking;
}

/** Every pitch on one day (MED-61). */
export function partnerDayPath(day: string, spaceId: string | null = null): string {
  return `${PARTNER_ROUTES.calendar}?${new URLSearchParams({ day, ...(spaceId ? { pitch: spaceId } : {}) })}`;
}

/** What the partner earned and spent in a month, "2026-12", or in this one (MED-62). */
export function partnerMoneyPath(month?: string): string {
  return month ? `${PARTNER_ROUTES.money}?month=${encodeURIComponent(month)}` : PARTNER_ROUTES.money;
}

/** The form that writes down an expense or other income. */
export function newMoneyPath(kind: MoneyKind): string {
  return `${PARTNER_ROUTES.money}/new?kind=${kind}`;
}

/** The form for a new event, filled in from one the partner already has (MED-57). */
export function copyEventPath(eventId: string): string {
  return `${PARTNER_ROUTES.newEvent}?copy=${encodeURIComponent(eventId)}`;
}

/** Every date of one of the partner's recurring events (MED-53). */
export function partnerSeriesPath(seriesId: string): string {
  return `${PARTNER_ROUTES.events}?series=${encodeURIComponent(seriesId)}`;
}

/** One guest of the partner: every event they booked. `guestId` is their account, or the contact the partner saved. */
export function partnerGuestPath(guestId: string): string {
  return `${PARTNER_ROUTES.guests}/${encodeURIComponent(guestId)}`;
}

/** Where staff book a guest who called or walked in (MED-34). */
export function partnerAddBookingPath(eventId: string): string {
  return `${partnerEventPath(eventId)}/book`;
}

export function partnerCheckInPath(eventId: string): string {
  return `${partnerEventPath(eventId)}/check-in`;
}

/**
 * Admin-only screens. The proxy leaves them alone: anyone who isn't an admin, signed in or not,
 * gets the same 404 as a page that doesn't exist, never a sign-in page that says they're there.
 */
export const ADMIN_ROUTES = {
  featureFlags: "/admin/feature-flags",
  /** Find accounts and events, ban, delete, and the audit log (issue #80). */
  home: "/admin",
  /** Payments owed back (issue #58). */
  refunds: "/admin/refunds",
  /** Verify groups (issue #79). */
  groups: "/admin/groups",
  /** Host payouts held for an admin to look at (issue #82). */
  payouts: "/admin/payouts",
  /** Events guests reported (issue #85). */
  reports: "/admin/reports",
  /** Paid events red flags sent to an admin before they go live (issue #86). */
  reviews: "/admin/reviews",
  /** Pitches and organizations with a deal, and their owners' invites (MED-17). */
  partners: "/admin/partners",
  /** How often limits refused someone, and changes to accounts (MED-47). */
  security: "/admin/security",
} as const;

/** One partner's deal and owner, for admins. */
export function adminPartnerPath(organizationId: string): string {
  return `${ADMIN_ROUTES.partners}/${encodeURIComponent(organizationId)}`;
}

/** The form that adds a partner. */
export const NEW_PARTNER_PATH = `${ADMIN_ROUTES.partners}/new`;

/** A group's own page. */
export function groupPath(groupId: string): string {
  return `${SIGNED_IN_ROUTES.myGroups}/${encodeURIComponent(groupId)}`;
}

/** A group's invite link (issue #34). */
export function joinPath(inviteCode: string): string {
  return `${SIGNED_IN_ROUTES.join}/${encodeURIComponent(inviteCode)}`;
}

/** "Host an event", set up to schedule a game for the group (issue #34). */
export function newGroupGamePath(groupId: string): string {
  return `${SIGNED_IN_ROUTES.newEvent}?${new URLSearchParams({ group: groupId })}`;
}

/** A guest's ticket for one booking. */
export function ticketPath(bookingId: string): string {
  return `${SIGNED_IN_ROUTES.tickets}/${encodeURIComponent(bookingId)}`;
}

/** The host's screen for editing, cancelling and seeing who's coming (issue #32). Needs an account. */
export function managePath(eventId: string): string {
  return `/events/${encodeURIComponent(eventId)}/manage`;
}

/** The host's check-in screen for an event (issue #31). Needs an account, like SIGNED_IN_ROUTES. */
export function checkInPath(eventId: string): string {
  return `/events/${encodeURIComponent(eventId)}/check-in`;
}

/** Where check-in screens send arrivals (MED-91). */
export function checkInApi(eventId: string): string {
  return `/api/check-in/${encodeURIComponent(eventId)}`;
}

/**
 * Screens anyone can open, signed in or not (issue #36): browsing events never needs an account,
 * only acting on them (booking, hosting) does.
 */
export const PUBLIC_ROUTES = {
  home: "/",
  /** Event search results, where the header search box sends its `q` query (issue #18). */
  eventSearch: "/events",
  /** Public profiles of people who host events, one each under it (MED-38). */
  people: "/people",
  /** Where Chapa sends people back after paying (issue #30). Public: the tx_ref is the key. */
  paymentReturn: "/payments/return",
  /**
   * A partner owner's invite link (MED-17). Public, so someone without an account sees what it is
   * for before signing up; accepting it needs the invited address.
   */
  partnerInvite: "/partner-invite",
} as const;

/** The link emailed to a partner's owner. */
export function partnerInvitePath(code: string): string {
  return `${PUBLIC_ROUTES.partnerInvite}/${encodeURIComponent(code)}`;
}

/** The code in the path of a partner's invite link, or null for any other path. */
export function partnerInviteCode(path: string | null): string | null {
  return path?.match(/^\/partner-invite\/([\w-]+)$/)?.[1] ?? null;
}

/** A host's public profile. */
export function personPath(userId: string): string {
  return `${PUBLIC_ROUTES.people}/${encodeURIComponent(userId)}`;
}

export const EVENT_SEARCH_PATH = PUBLIC_ROUTES.eventSearch;

/** Answers more of an event search as JSON, for the scrolling grid. Takes the same params as the page. */
export const EVENT_SEARCH_API = "/api/events/search";

/** Answers more of a host's public events, for the scrolling grid on their profile. */
export function hostedEventsApi(userId: string): string {
  return `/api/people/${encodeURIComponent(userId)}/events`;
}

/** A policy page's address (`/terms`), linked from every footer. Public, like PUBLIC_ROUTES. */
export function legalPath(slug: LegalSlug): `/${LegalSlug}` {
  return `/${slug}`;
}

export const LEGAL_PATHS: readonly string[] = LEGAL_SLUGS.map(legalPath);

/** An event's own public page (issue #27). */
export function eventPath(eventId: string): string {
  return `${PUBLIC_ROUTES.eventSearch}/${encodeURIComponent(eventId)}`;
}
export const EVENT_SEARCH_PARAM = "q";

/** The page Chapa returns to for one payment. */
export function paymentReturnPath(txRef: string): string {
  return `${PUBLIC_ROUTES.paymentReturn}?tx_ref=${encodeURIComponent(txRef)}`;
}
/** `?view=map` shows events on the map (issue #28); anything else is the list. */
export const EVENT_VIEW_PARAM = "view";
export type EventView = "list" | "map";

export function parseEventView(value: string | string[] | undefined): EventView {
  return (Array.isArray(value) ? value[0] : value) === "map" ? "map" : "list";
}
