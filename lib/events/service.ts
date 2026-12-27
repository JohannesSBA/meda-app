import "server-only";
import { listBookingHistory } from "@/lib/bookings/history";
import type { HistoryEntry } from "@/lib/bookings/history-rules";
import { io } from "next/cache";
import { cache } from "react";
import { isAdmin } from "@/lib/admin/access";
import { hasAdminAccess } from "@/lib/admin/queries";
import { findBooking } from "@/lib/bookings/queries";
import { isLiveBooking } from "@/lib/bookings/rules";
import { getDb, type Database } from "@/lib/db/client";
import type { EventRow } from "@/lib/db/schema";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { onlinePriceSantim } from "@/lib/events/payment";
import type { EventVisibility } from "@/lib/events/visibility";
import { logger, reportError, withErrorReporting } from "@/lib/errors";
import { notifyOwner } from "@/lib/notify-owner";
import { reviewNewEvents } from "@/lib/review/check";
import type { ReviewFlag } from "@/lib/review/rules";
import type { NewEventField, NewEventInput } from "@/lib/events/new-event";
import { checkHostCanSell } from "@/lib/hosts/check";
import { getHostCard, getPartnerHostCard } from "@/lib/hosts/card-queries";
import { getEventDetails, insertEvent, listOtherDates } from "@/lib/events/queries";
import { appUrl } from "@/lib/app-url";
import { appEmailSender } from "@/lib/email/app-sender";
import type { EmailMessage } from "@/lib/email/send-email";
import { eventCancelledEmail, eventChangedEmail, HOST_MESSAGE_MAX, hostMessageEmail } from "@/lib/events/emails";
import { loadEventActor } from "@/lib/events/access";
import { canOpenEvent, runsEvent } from "@/lib/events/rules";
import { asShownNow } from "@/lib/events/shown-now";
import { cancelHostedEvent, editHostedEvent, latestHostMessages, listAttendees, postHostMessage, type CancelEventResult, type EditResult } from "@/lib/events/manage";
import { lockWorkspace } from "@/lib/organizations/queries";
import { may } from "@/lib/organizations/rules";
import { checkSpaceFree, listSpaces } from "@/lib/organizations/spaces";
import { listPaymentsWithoutBooking } from "@/lib/payments/direct";
import { listMembers } from "@/lib/groups/members";
import { notify } from "@/lib/notifications/queries";
import { contactsFor } from "@/lib/people/queries";
import { ADMIN_ROUTES, EVENT_SEARCH_PATH, eventPath } from "@/lib/routes";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { featureEnabled } from "@/lib/feature-flags/service";
import { cancelLaterDates, changeLaterDates, type CancelLaterResult, type ChangeLaterResult, type GuestDates } from "@/lib/series/change";
import { extendSeries, listRunningSeries } from "@/lib/series/extend";
import { findSeries, insertSeries, insertSeriesDates, seriesDetails, seriesStart } from "@/lib/series/queries";
import { seriesDates, type SeriesPattern } from "@/lib/series/rules";
import { addisAbabaDate } from "@/lib/time";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/**
 * One event's details for its page and its metadata. Wrapped in React's `cache` so the page and
 * `generateMetadata` share one query per request; failures are reported with the event id. The event
 * counts as private while the public side is off (`asShownNow`).
 */
export const loadEventDetails = cache(
  withErrorReporting(
    (eventId: string) => ({ operation: "events.details", details: { eventId } }),
    async (eventId: string) => {
      // Spots held depend on the clock (pending holds expire), so read it at request time.
      await io();
      const db = getDb();
      const details = await getEventDetails(db, eventId, new Date());
      return details && { ...details, event: await asShownNow(db, details.event) };
    },
  ),
);

/** Whether this person, or a signed-out visitor, may open the event's page (MED-19). Shared by the page and its metadata. */
export const loadCanOpenEvent = cache(
  withErrorReporting(
    (event: EventRow, userId: string | null) => ({ operation: "events.can_open", userId: userId ?? undefined, details: { eventId: event.id } }),
    async (saved: EventRow, userId: string | null): Promise<boolean> => {
      const db = getDb();
      const event = await asShownNow(db, saved);
      if (event.visibility !== "private") return true;
      if (!userId) return false;
      const [actor, admin, booking] = await Promise.all([loadEventActor(db, userId), isAdmin(userId), findBooking(db, { eventId: event.id, userId })]);
      return canOpenEvent(event, {
        runsIt: runsEvent(event, actor, "takeBookings"),
        isAdmin: admin,
        booking: booking ? (isLiveBooking(booking, new Date()) ? "live" : "ended") : null,
      });
    },
  ),
);

/** The host card for an event page (issue #84): who hosts it, or the partner that runs it, and their track record on Meda. */
export const loadHostCard = cache(
  withErrorReporting(
    (hostId: string, organizationId: string | null = null) => ({ operation: "events.host_card", details: { hostId, organizationId } }),
    async (hostId: string, organizationId: string | null = null) => {
      // "Events hosted" counts events that have ended, which depends on the clock.
      await io();
      return organizationId ? getPartnerHostCard(getDb(), organizationId, new Date()) : getHostCard(getDb(), hostId, new Date());
    },
  ),
);

/** What publishing an event did: the new event's id, or why it was refused. */
export type HostEventResult =
  /** `inReview` lists the red flags that sent it to an admin before it goes live (issue #86). */
  | { ok: true; /** Of a series, its first date. */ eventId: string; /** The partner it belongs to, if any. */ organizationId: string | null; inReview: ReviewFlag[] }
  | { ok: false; reason: "not-organizer" }
  /** The host's partner is paused by an admin, or has no owner to host it (MED-18). */
  | { ok: false; reason: "paused" | "no-owner" }
  /** A partner's form was sent by someone who isn't in the partner any more. */
  | { ok: false; reason: "not-partner" }
  /** Their role in the partner doesn't include adding events (MED-64). */
  | { ok: false; reason: "not-allowed" }
  /** Recurring events are switched off (MED-53). */
  | { ok: false; reason: "feature-disabled" }
  /** Only partners add events while the public side is off (MED-59). */
  | { ok: false; reason: "not-open" }
  /** The host can't sell this paid event yet (issue #83): errors per form field. */
  | { ok: false; reason: "cannot-sell"; errors: Partial<Record<NewEventField, string>> }
  /** The partner's pitch is taken at that time, or no longer in use (MED-58). */
  | { ok: false; reason: "space-taken"; errors: Partial<Record<NewEventField, string>> };

/**
 * Publishes the event with `host` as its host. With `group`, it is a game of that group: only its
 * organizers may schedule one, and every other member is notified (issue #34).
 *
 * When `host` belongs to a partner (MED-18), the event is the partner's: everyone in it manages it,
 * and its owner is the organizer, because they are paid and hold the payout account. With `repeats`, `input`
 * is the first date of a series, and every date of the next 12 weeks is published with it (MED-53).
 */
export const hostEvent = withErrorReporting(
  ({ host, group }: { host: { id: string }; input: NewEventInput; now: Date; group?: { id: string; membersOnly: boolean }; asPartner?: boolean; visibility?: EventVisibility; repeats?: SeriesPattern; locale?: Locale }) => ({
    operation: "events.create",
    userId: host.id,
    details: group ? { groupId: group.id } : undefined,
  }),
  async ({
    host,
    input,
    now,
    group,
    asPartner = false,
    visibility = "private",
    repeats,
    locale,
  }: {
    host: { id: string };
    input: NewEventInput;
    now: Date;
    group?: { id: string; membersOnly: boolean };
    /** Sent from the partner workspace, so it must never become the person's own event. */
    asPartner?: boolean;
    /** Who a partner's event is shown to (MED-19). Everyone else's events are public. */
    visibility?: EventVisibility;
    /** Partners only. */
    repeats?: SeriesPattern;
    locale?: Locale;
  }): Promise<HostEventResult> => {
    const result = await getDb().transaction(async (tx): Promise<HostEventResult> => {
      const workspace = await lockWorkspace(tx, host.id);
      if ((asPartner || repeats) && !workspace) return { ok: false, reason: "not-partner" };
      if (workspace && !may(workspace, "runEvents")) return { ok: false, reason: "not-allowed" };
      if (!workspace && !(await readFeatureFlag(tx, "public_marketplace")) && !(await hasAdminAccess(tx, host.id))) return { ok: false, reason: "not-open" };
      if (workspace?.pausedAt) return { ok: false, reason: "paused" };
      if (workspace && !workspace.ownerId) return { ok: false, reason: "no-owner" };
      if (repeats && !(await readFeatureFlag(tx, "recurring_events"))) return { ok: false, reason: "feature-disabled" };
      // Groups are for regular accounts, so a partner's event never belongs to one.
      if (workspace && group) return { ok: false, reason: "not-organizer" };
      const members = group ? await listMembers(tx, group.id) : [];
      if (group && members.find((member) => member.userId === host.id)?.role !== "organizer") {
        return { ok: false, reason: "not-organizer" };
      }
      const organizerId = workspace?.ownerId ?? host.id;
      if (input.payment === "direct" && !workspace) return { ok: false, reason: "cannot-sell", errors: { payment: EVENT_FORM_COPY[locale ?? DEFAULT_LOCALE].errors.directPartnersOnly } };
      // Paid straight to the partner (MED-35), nothing is sold on Meda: no terms, bank account, cap or red flags.
      const priceSantim = onlinePriceSantim(input);
      const dates = repeats ? seriesDates(repeats, addisAbabaDate(now)) : [];
      const errors = await checkHostCanSell(tx, { hostId: organizerId, actorId: host.id, input: { capacity: input.capacity, priceSantim }, dates: Math.max(dates.length, 1), now, locale });
      if (errors) return { ok: false, reason: "cannot-sell", errors };
      const details = seriesDetails(input, visibility);
      const slots = repeats ? dates.map((date) => ({ ...input, startsAt: seriesStart(details, date) })) : [input];
      const taken = await checkSpaceFree(tx, { organizationId: workspace?.organizationId ?? null, spaceId: input.spaceId, slots, locale });
      if (taken) return { ok: false, reason: "space-taken", errors: taken };
      const eventIds =
        repeats && workspace
          ? await insertSeriesDates(tx, { series: await insertSeries(tx, { ...details, ...repeats, organizationId: workspace.organizationId }), dates, organizerId })
          : [await insertEvent(tx, { organizerId, organizationId: workspace?.organizationId ?? null, visibility: workspace ? visibility : "public", input, group })];
      const [eventId] = eventIds;
      const inReview = await reviewNewEvents(tx, { eventIds, hostId: organizerId, priceSantim, now });
      for (const member of members) {
        if (member.userId !== host.id) await notify(tx, { userId: member.userId, kind: "group_game", eventId });
      }
      return { ok: true, eventId, organizationId: workspace?.organizationId ?? null, inReview };
    });
    if (result.ok && result.inReview.length > 0) await alertOwnerOfReview({ eventId: result.eventId, title: input.title, flags: result.inReview });
    return result;
  },
);

/** Emails the owner that an event waits for an admin (issue #86). A failed email is logged, never fatal. */
async function alertOwnerOfReview({ eventId, title, flags }: { eventId: string; title: string; flags: ReviewFlag[] }): Promise<void> {
  await notifyOwner(
    {
      subject: `Event held for review: ${title}`,
      status: "look",
      text: "This event tripped red flags. It is not on sale until an admin lets it go live.",
      facts: [
        { label: "Event", value: `${title} (${eventId})` },
        { label: "Red flags", value: flags },
      ],
      action: { label: "Review the event", path: ADMIN_ROUTES.reviews },
    },
    { logger },
  );
}

/** The manage screen: the event and everyone who booked. Null for anyone who doesn't take its bookings, and for a rented pitch, which has a screen of its own. */
export const loadManageView = withErrorReporting(
  ({ eventId, hostId }: { eventId: string; hostId: string; now: Date }) => ({ operation: "events.manage_view", userId: hostId, details: { eventId } }),
  async ({ eventId, hostId, now }: { eventId: string; hostId: string; now: Date }) => {
    const db = getDb();
    const details = await getEventDetails(db, eventId, now);
    const actor = await loadEventActor(db, hostId);
    if (!details || details.event.isRental || !runsEvent(details.event, actor, "takeBookings")) return null;
    const { organizationId, seriesId } = details.event;
    const [attendees, paymentsWithoutBooking, series, spaces, history] = await Promise.all([
      listAttendees(db, eventId),
      listPaymentsWithoutBooking(db, eventId),
      organizationId && seriesId ? findSeries(db, { organizationId, seriesId }) : null,
      organizationId ? listSpaces(db, organizationId) : [],
      organizationId ? listBookingHistory(db, { organizationId, eventId }) : new Map<string, HistoryEntry[]>(),
    ]);
    return { event: details.event, canChangeEvent: runsEvent(details.event, actor, "runEvents"), spotsTaken: details.spotsTaken, attendees, paymentsWithoutBooking, series, spaces, history };
  },
);

/** Emails `userIds`; a failed email is reported, never fatal. Returns how many went out. */
async function emailGuests(
  userIds: string[],
  build: (contact: { userId: string; name: string; email: string }) => EmailMessage,
  eventId: string,
): Promise<number> {
  const send = appEmailSender();
  if (!send || userIds.length === 0) return 0;
  const contacts = await contactsFor(getDb(), userIds);
  let delivered = 0;
  for (const contact of contacts) {
    try {
      await send(build(contact));
      delivered += 1;
    } catch (error) {
      await reportError(error, { operation: "events.guest_email", userId: contact.userId, details: { eventId } });
    }
  }
  return delivered;
}

/** Saves the host's edit; guests are notified and emailed when the time or the place moved. */
export const saveEventEdit = withErrorReporting(
  ({ eventId, hostId }: { eventId: string; hostId: string; input: NewEventInput; visibility?: EventVisibility; now: Date; locale?: Locale }) => ({ operation: "events.edit", userId: hostId, details: { eventId } }),
  async ({ eventId, hostId, input, visibility, now, locale }: { eventId: string; hostId: string; input: NewEventInput; visibility?: EventVisibility; now: Date; locale?: Locale }): Promise<EditResult> => {
    const result = await editHostedEvent(getDb(), { eventId, hostId, input, visibility, now, locale });
    if (result.ok && result.inReview.length > 0) await alertOwnerOfReview({ eventId, title: input.title, flags: result.inReview });
    if (result.ok) {
      await emailGuests(result.notifiedGuestIds, ({ name, email }) => eventChangedEmail({ to: email, name, events: [input], link: appUrl(eventPath(eventId)) }), eventId);
    }
    return result;
  },
);

type LaterEdit = { eventId: string; hostId: string; input: NewEventInput; visibility?: EventVisibility; repeats?: SeriesPattern; now: Date; locale?: Locale };

/** Saves an edit over a date of a series and every later one (MED-54). Each guest gets one email, with all their dates that moved. */
export const saveLaterDatesEdit = withErrorReporting(
  ({ eventId, hostId }: LaterEdit) => ({ operation: "events.edit_later_dates", userId: hostId, details: { eventId } }),
  async (request: LaterEdit): Promise<ChangeLaterResult> => {
    const { eventId, input } = request;
    const result = await changeLaterDates(getDb(), request);
    if (!result.ok) return result;
    if (result.inReview.length > 0) await alertOwnerOfReview({ eventId, title: input.title, flags: result.inReview });
    const guests = new Map(result.guests.map((guest) => [guest.userId, guest]));
    await emailGuests(
      [...guests.keys()],
      ({ userId, name, email }) => {
        const { eventId: first, startsAt } = guests.get(userId) as GuestDates;
        return eventChangedEmail({ to: email, name, events: onDates(input, startsAt), link: appUrl(eventPath(first)) });
      },
      eventId,
    );
    return result;
  },
);

/** Fills every running series 12 weeks ahead (MED-55). One that fails is reported and doesn't stop the others. */
export const extendRunningSeries = withErrorReporting(
  { operation: "events.extend_series" },
  async (now: Date): Promise<{ added: number; waiting: number; failed: number }> => {
    const db = getDb();
    const total = { added: 0, waiting: 0, failed: 0 };
    for (const running of await listRunningSeries(db, now)) {
      try {
        const result = await extendSeries(db, { ...running, now });
        if (!result) continue;
        total.added += result.eventIds.length;
        total.waiting += result.waiting;
        if (result.inReview.length > 0) await alertOwnerOfReview({ eventId: result.eventIds[0], title: result.title, flags: result.inReview });
      } catch (error) {
        total.failed += 1;
        await reportError(error, { operation: "events.extend_one_series", userId: running.ownerId, details: { seriesId: running.seriesId } });
      }
    }
    return total;
  },
);

/** The other dates of an event's series that anyone can book, for its page (MED-55): the lists only show the next one. */
export const loadOtherDates = withErrorReporting(
  ({ eventId }: { eventId: string; seriesId: string; now: Date }) => ({ operation: "events.other_dates", details: { eventId } }),
  (request: { eventId: string; seriesId: string; now: Date }) => listOtherDates(getDb(), request),
);

/** The same event on each of a guest's dates. */
function onDates<Event extends object>(event: Event, [first, ...others]: GuestDates["startsAt"]): [Event & { startsAt: Date }, ...(Event & { startsAt: Date })[]] {
  return [{ ...event, startsAt: first }, ...others.map((startsAt) => ({ ...event, startsAt }))];
}

/** Cancels the host's event: guests are notified and emailed, and the owner is alerted about refunds. */
export const cancelEvent = withErrorReporting(
  ({ eventId, hostId }: { eventId: string; hostId: string; now: Date }) => ({ operation: "events.cancel", userId: hostId, details: { eventId } }),
  async ({ eventId, hostId, now }: { eventId: string; hostId: string; now: Date }): Promise<CancelEventResult> =>
    cancelAndTellGuests({ eventId, actorId: hostId, now, cancel: (db) => cancelHostedEvent(db, { eventId, hostId, now }) }),
);

/** Cancels a date of a series and every later one (MED-54), and tells each guest once. */
export const cancelLaterEvents = withErrorReporting(
  ({ eventId, hostId }: { eventId: string; hostId: string; now: Date }) => ({ operation: "events.cancel_later_dates", userId: hostId, details: { eventId } }),
  async ({ eventId, hostId, now }: { eventId: string; hostId: string; now: Date }): Promise<CancelLaterResult> => {
    const db = getDb();
    const details = await getEventDetails(db, eventId, now);
    const result = await cancelLaterDates(db, { eventId, hostId, now });
    if (result.ok && details) await tellCancelledGuests({ ...result, eventId, actorId: hostId, event: details.event });
    return result;
  },
);

/** Alerts the owner about refunds owed, then emails each guest every date of `event` that was cancelled for them. */
async function tellCancelledGuests({ eventId, actorId, event, guests, refundDue }: { eventId: string; actorId: string; event: EventRow; guests: (Pick<GuestDates, "userId" | "startsAt"> & { paid: boolean })[]; refundDue: string[] }): Promise<void> {
  if (refundDue.length > 0) {
    await reportError(new Error("An event with paid bookings was cancelled; refund them in Chapa"), {
      operation: "payments.refund_due",
      userId: actorId,
      details: { eventId, txRefs: refundDue },
    });
  }
  const byId = new Map(guests.map((guest) => [guest.userId, guest]));
  const link = (await featureEnabled("public_marketplace")) ? appUrl(EVENT_SEARCH_PATH) : null;
  await emailGuests(
    [...byId.keys()],
    ({ userId, name, email }) => {
      const { startsAt, paid } = byId.get(userId) as (typeof guests)[number];
      return eventCancelledEmail({ to: email, name, events: onDates(event, startsAt), paid, link });
    },
    eventId,
  );
}

/**
 * Runs `cancel`, then emails every guest it cancelled and alerts the owner about refunds owed.
 * Shared by a host cancelling (above) and an admin deleting an event (lib/admin/service.ts).
 */
export async function cancelAndTellGuests<Result extends { ok: false } | (Extract<CancelEventResult, { ok: true }>)>({
  eventId,
  actorId,
  now,
  cancel,
}: {
  eventId: string;
  actorId: string;
  now: Date;
  cancel: (db: Database) => Promise<Result>;
}): Promise<Result> {
  const db = getDb();
  const details = await getEventDetails(db, eventId, now);
  const result = await cancel(db);
  if (!result.ok || !details) return result;
  const { event } = details;
  const guests = result.cancelledGuestIds.map((userId) => ({ userId, startsAt: [event.startsAt] satisfies [Date], paid: result.paidGuestIds.includes(userId) }));
  await tellCancelledGuests({ eventId, actorId, event, guests, refundDue: result.refundDue });
  return result;
}

/**
 * Sends a short note from the host to everyone holding spots: saved for the event page, a
 * notification each, and an email to each who has an address (issue #60). Returns how many it
 * reached: everyone holding spots, since all of them get the notification.
 */
export const messageGuests = withErrorReporting(
  ({ eventId, hostId }: { eventId: string; hostId: string; note: string; now: Date }) => ({ operation: "events.message_guests", userId: hostId, details: { eventId } }),
  async ({ eventId, hostId, note, now }: { eventId: string; hostId: string; note: string; now: Date }): Promise<{ ok: true; sent: number } | { ok: false; reason: "not-host" | "empty" }> => {
    const text = note.trim();
    if (!text || text.length > HOST_MESSAGE_MAX) return { ok: false, reason: "empty" };
    const db = getDb();
    const details = await getEventDetails(db, eventId, now);
    const posted = await postHostMessage(db, { eventId, hostId, body: text, now });
    if (!posted.ok || !details) return { ok: false, reason: "not-host" };
    await emailGuests(posted.guestIds, ({ name, email }) => hostMessageEmail({ to: email, name, event: details.event, note: text, link: appUrl(eventPath(eventId)) }), eventId);
    return { ok: true, sent: posted.guestIds.length };
  },
);

/** The host's latest messages about an event, for the people who booked it (issue #60). */
export const loadHostMessages = withErrorReporting(
  (eventId: string) => ({ operation: "events.load_host_messages", details: { eventId } }),
  async (eventId: string) => latestHostMessages(getDb(), eventId),
);
