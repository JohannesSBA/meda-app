import "server-only";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import type { SessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { reportError, withErrorReporting } from "@/lib/errors";
import { listBookingHistory } from "@/lib/bookings/history";
import { findRental } from "@/lib/bookings/rentals";
import { addDays, dayStart, monthWeeks, weekdayOf, weekDays, type CalendarSpan } from "@/lib/organizations/calendar";
import { firstFree, pitchDay } from "@/lib/organizations/day-board";
import { editContact, eraseContact, type ContactInput } from "@/lib/organizations/contacts";
import { findWorkspaceGuest, listGuestBookings, listWorkspaceGuests } from "@/lib/organizations/guest-queries";
import { findEventNote, saveEventNote, type NoteInput } from "@/lib/organizations/event-notes";
import type { EventsFilter, WorkspaceView } from "@/lib/organizations/event-filter";
import { findDeal, findMembership, type Membership } from "@/lib/organizations/queries";
import { may, type Permission, type StaffAccess } from "@/lib/organizations/rules";
import { emailInvite } from "@/lib/organizations/service";
import { addSpace, listSpaces, renameSpace, restoreSpace, retireSpace } from "@/lib/organizations/spaces";
import { addClosure, addSpaceLike, findSpaceDetails, findVenuePlace, listClosuresBetween, listSpaceHours, removeClosure, saveSpaceSetup, saveVenuePlace, saveWholeSpace } from "@/lib/organizations/space-setup";
import { minutesToTime, type ClosureInput, type SpaceSetup, type VenuePlace } from "@/lib/organizations/space-setup-rules";
import { changeStaffAccess, inviteStaff, listTeam, removeStaff, withdrawStaffInvite } from "@/lib/organizations/team";
import { CALENDAR_DAY_EVENTS, findNextUp, findWorkspaceEvent, listAllWorkspaceEvents, listCalendarDays, listDayEvents, listFilterChoices, listWorkspaceBookings, listWorkspaceEvents } from "@/lib/organizations/workspace-queries";
import { PARTNER_ROUTES } from "@/lib/routes";
import { listBlockedDates } from "@/lib/series/extend";
import { findSeries, listLeftOverDates } from "@/lib/series/queries";
import { addisAbabaDate } from "@/lib/time";
import { isUuid } from "@/lib/uuid";

/** The partner workspace for its screens and actions (MED-18). */

/** The partner this account belongs to, or null for a regular account. Asked once per request. */
export const loadMembership = cache(
  withErrorReporting(
    (userId: string) => ({ operation: "organizations.membership", userId }),
    (userId: string) => findMembership(getDb(), userId),
  ),
);

export type Workspace = Membership & { user: SessionUser };

/**
 * Who is working in which partner. Every workspace screen starts here: a regular account gets a 404,
 * and so does a member whose role doesn't include `permission` (MED-64).
 */
export const requireWorkspace = cache(async (permission?: Permission): Promise<Workspace> => {
  const user = await getSignedInUser();
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);
  const membership = await loadMembership(user.id);
  if (!membership || (permission && !may(membership, permission))) notFound();
  return { ...membership, user };
});

/**
 * On pages for regular accounts: sends a partner account to its workspace. If the lookup fails, the
 * page shows as usual, because a regular account should never lose its pages over this.
 */
export async function sendPartnersToWorkspace(path: string = PARTNER_ROUTES.calendar): Promise<void> {
  let isPartner = false;
  try {
    const user = await getSignedInUser();
    isPartner = user !== null && (await findMembership(getDb(), user.id)) !== null;
  } catch (error) {
    unstable_rethrow(error);
    await reportError(error, { operation: "organizations.send_to_workspace" });
  }
  if (isPartner) redirect(path);
}

type CalendarRequest = { organizationId: string; spaceId: string | null; span: Exclude<CalendarSpan, { day: string }>; now: Date };

/** The weeks of a month, or one week, with each day's events, for the calendar. */
export const loadCalendar = withErrorReporting(
  ({ organizationId, span }: CalendarRequest) => ({ operation: "organizations.calendar", details: { organizationId, ...span } }),
  async ({ organizationId, spaceId, span, now }: CalendarRequest) => {
    const isWeek = "monday" in span;
    const weeks = isWeek ? [weekDays(span.monday)] : monthWeeks(span.month);
    const lastWeek = weeks[weeks.length - 1];
    const from = dayStart(weeks[0][0]);
    const to = dayStart(addDays(lastWeek[lastWeek.length - 1], 1));
    if (!from || !to) throw new RangeError(`Expected a month or a Monday, got ${JSON.stringify(span)}`);
    return { weeks, days: await listCalendarDays(getDb(), { organizationId, spaceId, from, to, perDay: CALENDAR_DAY_EVENTS[isWeek ? "week" : "month"], now }) };
  },
);

/** Every pitch and room the partner has, retired ones last. Asked once per request. */
export const loadSpaces = cache(
  withErrorReporting(
    (organizationId: string) => ({ operation: "organizations.all_spaces", details: { organizationId } }),
    (organizationId: string) => listSpaces(getDb(), organizationId),
  ),
);

type DayRequest = { organizationId: string; spaceId: string | null; day: string; now: Date };

/** A day on each pitch (MED-61): those in use, and a retired one that still had something on. What isn't on a pitch comes apart. */
export const loadDayBoard = withErrorReporting(
  ({ organizationId, day }: DayRequest) => ({ operation: "organizations.day_board", details: { organizationId, day } }),
  async ({ organizationId, spaceId, day, now }: DayRequest) => {
    const from = dayStart(day);
    const to = dayStart(addDays(day, 1));
    if (!from || !to) throw new RangeError(`Expected a day, got ${day}`);
    const db = getDb();
    const [spaces, events] = await Promise.all([loadSpaces(organizationId), listDayEvents(db, { organizationId, spaceId, from, to, now })]);
    const shown = spaces.filter(({ id, retiredAt }) => (spaceId ? id === spaceId : !retiredAt || events.some((event) => event.spaceId === id)));
    const ids = shown.map(({ id }) => id);
    const [hours, closures] = await Promise.all([listSpaceHours(db, ids), listClosuresBetween(db, { spaceIds: ids, from, to })]);
    const pitches = shown.map((space) => ({
      space,
      ...pitchDay({
        dayStart: from,
        weekday: weekdayOf(day),
        hours: hours.get(space.id) ?? [],
        events: events.filter((event) => event.spaceId === space.id),
        closures: closures.filter((closure) => closure.spaceId === space.id),
        now,
      }),
    }));
    return { pitches, events, elsewhere: events.filter((event) => event.spaceId === null) };
  },
);

/** What is on now or comes next, for the calendar's first card. */
export const loadNextUp = withErrorReporting(
  ({ organizationId }: Omit<DayRequest, "day">) => ({ operation: "organizations.next_up", details: { organizationId } }),
  (request: Omit<DayRequest, "day">) => findNextUp(getDb(), request),
);

/** How many days ahead the next free hour is looked for: a week shows every weekday's hours. */
const FREE_HOUR_DAYS = 7;

/** The next hour that a pitch is free, for the setup wizard's first booking (MED-80). Null when nothing is free this week. */
export async function loadNextFreeHour({ organizationId, now }: { organizationId: string; now: Date }): Promise<{ spaceId: string; day: string; time: string; minutes: number } | null> {
  const today = addisAbabaDate(now);
  for (let ahead = 0; ahead < FREE_HOUR_DAYS; ahead += 1) {
    const day = addDays(today, ahead);
    const { pitches } = await loadDayBoard({ organizationId, spaceId: null, day, now });
    const start = dayStart(day);
    const free = start && firstFree(pitches, (now.getTime() - start.getTime()) / 60_000);
    if (free) return { spaceId: free.pitch.space.id, day, time: minutesToTime(free.from), minutes: free.minutes };
  }
  return null;
}

/** One of the partner's pitches booked by a guest (MED-61), with who did what to it (MED-62), or null when it isn't one or isn't theirs. */
export const loadRental = withErrorReporting(
  (details: { organizationId: string; eventId: string }) => ({ operation: "organizations.rental", details }),
  async (request: { organizationId: string; eventId: string }) => {
    const rental = await findRental(getDb(), request);
    return rental && { rental, history: (await listBookingHistory(getDb(), request)).get(rental.bookingId) ?? [] };
  },
);

type ListRequest = { organizationId: string; page: number; now: Date };

export const loadWorkspaceEvents = withErrorReporting(
  ({ organizationId, page }: ListRequest & { filter: EventsFilter }) => ({ operation: "organizations.events", details: { organizationId, page } }),
  (request: ListRequest & { filter: EventsFilter }) => listWorkspaceEvents(getDb(), request),
);

export const loadEventsToExport = withErrorReporting(
  ({ organizationId }: Omit<ListRequest, "page"> & { filter: EventsFilter }) => ({ operation: "organizations.export_events", details: { organizationId } }),
  (request: Omit<ListRequest, "page"> & { filter: EventsFilter }) => listAllWorkspaceEvents(getDb(), request),
);

export const loadFilterChoices = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.filter_choices", details: { organizationId } }),
  (organizationId: string) => listFilterChoices(getDb(), organizationId),
);

type EventRequest = { organizationId: string; eventId: string };

/** The event a new one is copied from (MED-57), or null when it isn't the partner's. */
export const loadEventToCopy = withErrorReporting(
  (details: EventRequest) => ({ operation: "organizations.event_to_copy", details }),
  async (request: EventRequest) => (isUuid(request.eventId) ? findWorkspaceEvent(getDb(), request) : null),
);

/** The team's note about an event, or null when there is none or it isn't theirs. */
export const loadEventNote = withErrorReporting(
  (details: EventRequest) => ({ operation: "organizations.event_note", details }),
  async (request: EventRequest) => (isUuid(request.eventId) ? findEventNote(getDb(), request) : null),
);

/** `actorId` is the signed-in person; the change itself checks they're in the partner. */
export const changeEventNote = withErrorReporting(
  ({ actorId, eventId }: NoteInput) => ({ operation: "organizations.change_event_note", userId: actorId, details: { eventId } }),
  (request: NoteInput) => saveEventNote(getDb(), request),
);

/** One of the partner's recurring events (MED-53) with its dates to move or cancel (MED-54), or null when it isn't theirs. */
export const loadWorkspaceSeries = withErrorReporting(
  ({ organizationId, seriesId }: { organizationId: string; seriesId: string; now: Date }) => ({ operation: "organizations.series", details: { organizationId, seriesId } }),
  async (request: { organizationId: string; seriesId: string; now: Date }) => {
    if (!isUuid(request.seriesId)) return null;
    const db = getDb();
    const series = await findSeries(db, request);
    if (!series) return null;
    const [leftOver, blocked] = await Promise.all([listLeftOverDates(db, request), listBlockedDates(db, { series, now: request.now })]);
    return { ...series, leftOver, blocked };
  },
);

export const loadWorkspaceBookings = withErrorReporting(
  ({ organizationId, page }: ListRequest & { view: WorkspaceView }) => ({ operation: "organizations.bookings", details: { organizationId, page } }),
  (request: ListRequest & { view: WorkspaceView }) => listWorkspaceBookings(getDb(), request),
);

export const loadWorkspaceGuests = withErrorReporting(
  // Without the query: it's a guest's name or phone number.
  ({ organizationId, page }: ListRequest & { query: string }) => ({ operation: "organizations.guests", details: { organizationId, page } }),
  (request: ListRequest & { query: string }) => listWorkspaceGuests(getDb(), request),
);

/** One guest and a page of what they booked, or null when they never booked with the partner. */
export const loadWorkspaceGuest = withErrorReporting(
  ({ organizationId, guestId }: ListRequest & { guestId: string }) => ({ operation: "organizations.guest", details: { organizationId, guestId } }),
  async (request: ListRequest & { guestId: string }) => {
    const db = getDb();
    const [guest, bookings] = await Promise.all([findWorkspaceGuest(db, request), listGuestBookings(db, request)]);
    return guest && { guest, bookings };
  },
);

type GuestChange = { contactId: string; actorId: string; now: Date };

/** `actorId` is the signed-in person; the change itself checks they're in the partner. */
export const editGuest = withErrorReporting(
  ({ actorId, contactId }: GuestChange & { contact: ContactInput }) => ({ operation: "organizations.edit_guest", userId: actorId, details: { contactId } }),
  (request: GuestChange & { contact: ContactInput }) => editContact(getDb(), request),
);

export const eraseGuest = withErrorReporting(
  ({ actorId, contactId }: GuestChange) => ({ operation: "organizations.erase_guest", userId: actorId, details: { contactId } }),
  (request: GuestChange) => eraseContact(getDb(), request),
);

/** The pitches and rooms something can go on (MED-58), and whether Meda knows where the venue is (MED-60). */
export const loadBookingChoices = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.booking_choices", details: { organizationId } }),
  async (organizationId: string) => {
    const [spaces, place] = await Promise.all([loadSpaces(organizationId), findVenuePlace(getDb(), organizationId)]);
    return { spaces: spaces.filter((space) => !space.retiredAt), hasPlace: place !== null };
  },
);

/** The pitches and rooms an event can go on (MED-58). */
export const loadSpacesInUse = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.spaces", details: { organizationId } }),
  async (organizationId: string) => (await loadSpaces(organizationId)).filter((space) => !space.retiredAt),
);

/** The pitches and rooms in use, each with its opening hours, for the setup wizard (MED-77). */
export const loadPitchesWithHours = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.spaces_with_hours", details: { organizationId } }),
  async (organizationId: string) => {
    const spaces = await loadSpacesInUse(organizationId);
    const hours = await listSpaceHours(getDb(), spaces.map(({ id }) => id));
    return spaces.map((space) => ({ space, hours: hours.get(space.id) ?? [] }));
  },
);

type SpaceRequest = { ownerId: string; spaceId: string };

/** `ownerId` is the signed-in person; each change checks they own a partner, and that the pitch is its own. */
export const addPitch = withErrorReporting(
  ({ ownerId }: { ownerId: string; name: string }) => ({ operation: "organizations.add_space", userId: ownerId }),
  (request: { ownerId: string; name: string }) => addSpace(getDb(), request),
);

export const renamePitch = withErrorReporting(
  ({ ownerId, spaceId }: SpaceRequest & { name: string }) => ({ operation: "organizations.rename_space", userId: ownerId, details: { spaceId } }),
  (request: SpaceRequest & { name: string }) => renameSpace(getDb(), request),
);

export const savePitch = withErrorReporting(
  ({ ownerId, spaceId }: Parameters<typeof saveWholeSpace>[1]) => ({ operation: "organizations.save_space", userId: ownerId, details: { spaceId } }),
  (request: Parameters<typeof saveWholeSpace>[1]) => saveWholeSpace(getDb(), request),
);

export const addPitchLike = withErrorReporting(
  ({ ownerId, spaceId }: SpaceRequest & { name: string }) => ({ operation: "organizations.add_space_like", userId: ownerId, details: { spaceId } }),
  (request: SpaceRequest & { name: string }) => addSpaceLike(getDb(), request),
);

export const retirePitch = withErrorReporting(
  ({ ownerId, spaceId }: SpaceRequest & { now: Date }) => ({ operation: "organizations.retire_space", userId: ownerId, details: { spaceId } }),
  (request: SpaceRequest & { now: Date }) => retireSpace(getDb(), request),
);

export const restorePitch = withErrorReporting(
  ({ ownerId, spaceId }: SpaceRequest) => ({ operation: "organizations.restore_space", userId: ownerId, details: { spaceId } }),
  (request: SpaceRequest) => restoreSpace(getDb(), request),
);

/** One of the partner's pitches with its hours and closures (MED-60), or null when it isn't theirs. */
export const loadSpaceDetails = withErrorReporting(
  ({ organizationId, spaceId }: { organizationId: string; spaceId: string; now: Date }) => ({ operation: "organizations.space_details", details: { organizationId, spaceId } }),
  (request: { organizationId: string; spaceId: string; now: Date }) => findSpaceDetails(getDb(), request),
);

export const changePitchSetup = withErrorReporting(
  ({ ownerId, spaceId }: SpaceRequest & { setup: SpaceSetup }) => ({ operation: "organizations.save_space_setup", userId: ownerId, details: { spaceId } }),
  (request: SpaceRequest & { setup: SpaceSetup }) => saveSpaceSetup(getDb(), request),
);

export const closePitch = withErrorReporting(
  ({ ownerId, spaceId }: SpaceRequest & { closure: ClosureInput }) => ({ operation: "organizations.add_closure", userId: ownerId, details: { spaceId } }),
  (request: SpaceRequest & { closure: ClosureInput }) => addClosure(getDb(), request),
);

export const reopenPitch = withErrorReporting(
  ({ ownerId, spaceId, closureId }: SpaceRequest & { closureId: string }) => ({ operation: "organizations.remove_closure", userId: ownerId, details: { spaceId, closureId } }),
  (request: SpaceRequest & { closureId: string }) => removeClosure(getDb(), request),
);

/** The staff and who is invited, for the setup wizard (MED-79). */
export const loadTeam = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.team", details: { organizationId } }),
  (organizationId: string) => listTeam(getDb(), organizationId),
);

/** Where the venue is, or a suggestion from its latest event, for the setup wizard (MED-78). */
export const loadVenuePlace = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.venue_place", details: { organizationId } }),
  (organizationId: string) => findVenuePlace(getDb(), organizationId),
);

export const changeVenuePlace = withErrorReporting(
  ({ ownerId }: { ownerId: string; place: VenuePlace }) => ({ operation: "organizations.save_venue_place", userId: ownerId }),
  (request: { ownerId: string; place: VenuePlace }) => saveVenuePlace(getDb(), request),
);

/** The deal, the staff, the pitches and where the venue is, for the owner's settings. */
export const loadOwnerSettings = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.owner_settings", details: { organizationId } }),
  async (organizationId: string) => {
    const db = getDb();
    const [deal, team, spaces, place] = await Promise.all([findDeal(db, organizationId), listTeam(db, organizationId), listSpaces(db, organizationId), findVenuePlace(db, organizationId)]);
    return { deal, team, spaces, place };
  },
);

export type OwnerSettings = Awaited<ReturnType<typeof loadOwnerSettings>>;

/** Invites staff and emails the link. `ownerId` is the signed-in person; the change itself checks they own a partner. */
export const inviteToTeam = withErrorReporting(
  ({ ownerId }: { ownerId: string; email: string; access: StaffAccess; now: Date }) => ({ operation: "organizations.invite_staff", userId: ownerId }),
  async (request: { ownerId: string; email: string; access: StaffAccess; now: Date }) => {
    const result = await inviteStaff(getDb(), request);
    return result.ok ? { ok: true as const, emailed: await emailInvite(request.ownerId, request.access.role, result.invite) } : result;
  },
);

export const withdrawInvite = withErrorReporting(
  ({ ownerId }: { ownerId: string; inviteId: string }) => ({ operation: "organizations.withdraw_invite", userId: ownerId }),
  async (request: { ownerId: string; inviteId: string }) => (isUuid(request.inviteId) ? withdrawStaffInvite(getDb(), request) : { ok: true as const }),
);

export const changeTeamAccess = withErrorReporting(
  ({ ownerId }: { ownerId: string; userId: string; access: StaffAccess }) => ({ operation: "organizations.change_staff_role", userId: ownerId }),
  (request: { ownerId: string; userId: string; access: StaffAccess }) => changeStaffAccess(getDb(), { ...request, now: new Date() }),
);

export const removeFromTeam = withErrorReporting(
  ({ ownerId }: { ownerId: string; userId: string }) => ({ operation: "organizations.remove_staff", userId: ownerId }),
  (request: { ownerId: string; userId: string }) => removeStaff(getDb(), request),
);
