import { eventReports, hostMessages, notifications } from "@/lib/db/schema";
import { EVENTS, eventId, type EventKey } from "@/lib/db/seeds/events";
import { PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, minutesFrom, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import type { NotificationKind } from "@/lib/notifications/kinds";
import type { ReportReason } from "@/lib/reports/rules";

type SeedReport = { event: EventKey; reporter: PersonKey; reason: ReportReason; note?: string; booked: boolean; dismissed?: true };

const REPORTS: readonly SeedReport[] = [
  // Three guests who booked: enough to pause sales.
  { event: "reportedHike", reporter: "yonas", reason: "fake", note: "The host doesn't answer and the meeting point doesn't exist.", booked: true },
  { event: "reportedHike", reporter: "liya", reason: "wrong-details", booked: true },
  { event: "reportedHike", reporter: "abel", reason: "unsafe", note: "No guide and no first aid.", booked: true },
  { event: "payoutReported", reporter: "marta", reason: "host-no-show", booked: true },
  { event: "parkYoga", reporter: "marta", reason: "other", note: "Is there parking?", booked: false, dismissed: true },
];

/** Who each kind of notification goes to, and about which event. */
const NOTIFICATIONS: Record<NotificationKind, { event: EventKey; to: PersonKey }> = {
  booking_confirmed: { event: "parkYoga", to: "yonas" },
  payment_received: { event: "parkYoga", to: "selam" },
  event_changed: { event: "openMic", to: "yonas" },
  event_cancelled: { event: "cancelledConcert", to: "yonas" },
  group_game: { event: "membersGame", to: "yonas" },
  host_message: { event: "sunriseRun", to: "yonas" },
  hold_expired: { event: "parkYoga", to: "abel" },
  sales_paused: { event: "reportedHike", to: "hanna" },
  sales_resumed: { event: "danceWorkshop", to: "hanna" },
  event_in_review: { event: "heldConference", to: "hanna" },
  event_review_cleared: { event: "danceWorkshop", to: "hanna" },
};

const MESSAGES: readonly { event: EventKey; body: string }[] = [
  { event: "sunriseRun", body: "We meet at the park gate at 6:00. Bring water and a light jacket." },
  { event: "liveTournament", body: "Pitch 2 is ready. Please check in before your first match." },
];

/** What people did around events: reports, host messages and notifications. */
export const activity: SeedArea = {
  name: "activity",
  async clear(db) {
    await db.delete(eventReports).where(isSeeded(eventReports.id));
    await db.delete(hostMessages).where(isSeeded(hostMessages.id));
    await db.delete(notifications).where(isSeeded(notifications.id));
  },
  async fill(db, now) {
    await db.insert(eventReports).values(
      REPORTS.map(({ event, reporter, reason, note, booked, dismissed }) => ({
        id: seedId(`report:${event}:${reporter}`),
        eventId: eventId(event),
        reporterId: PEOPLE[reporter].id,
        reason,
        note: note ?? null,
        reporterBooked: booked,
        createdAt: daysFrom(now, -2),
        ...(dismissed ? { dismissedAt: daysFrom(now, -1), dismissedBy: PEOPLE.admin.id } : {}),
      })),
    );
    await db.insert(hostMessages).values(
      MESSAGES.map(({ event, body }) => ({ id: seedId(`message:${event}`), eventId: eventId(event), hostId: PEOPLE[EVENTS[event].host].id, body, createdAt: minutesFrom(now, -90) })),
    );
    await db.insert(notifications).values(
      (Object.keys(NOTIFICATIONS) as NotificationKind[]).map((kind, index) => ({
        id: seedId(`notification:${kind}`),
        kind,
        eventId: eventId(NOTIFICATIONS[kind].event),
        userId: PEOPLE[NOTIFICATIONS[kind].to].id,
        createdAt: minutesFrom(now, -60 * (index + 1)),
        // Every other one has been read.
        readAt: index % 2 === 0 ? null : minutesFrom(now, -30),
      })),
    );
  },
};
