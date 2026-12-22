import { and, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, events, organizations, profilePictures, userProfiles } from "@/lib/db/schema";
import { finishedSql, publiclyHostedSql } from "@/lib/events/queries";
import { profilePictureUrl } from "@/lib/profile/picture-rules";

/** What the host card on an event page shows about the person hosting it (issue #84). */
export type HostCard = {
  name: string;
  /** Their uploaded picture, or null to show initials. */
  image: string | null;
  /** When Meda first saw them (user_profiles.created_at). */
  onMedaSince: Date;
  /** Their events that have ended and weren't cancelled. */
  eventsHosted: number;
  /** Guests checked in across all their events with an account (each spot of a checked-in booking counts). */
  guestsCheckedIn: number;
  /** Whether they have a public profile: only people who host an event anyone can find do. */
  hasPublicProfile: boolean;
};

/** Events that have ended and guests checked in, over the events `mine` picks. Guests a partner added by hand don't count: it could add any number (MED-34). */
async function trackRecord(db: Database, mine: SQL, now: Date): Promise<Pick<HostCard, "eventsHosted" | "guestsCheckedIn">> {
  const [hosted] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(events)
    .where(and(mine, isNull(events.cancelledAt), finishedSql(now)));
  const [guests] = await db
    .select({ count: sql<number>`coalesce(sum(${bookings.spots}), 0)::int` })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(and(mine, isNotNull(bookings.userId), isNotNull(bookings.checkedInAt)));
  return { eventsHosted: hosted?.count ?? 0, guestsCheckedIn: guests?.count ?? 0 };
}

/** The card for `hostId`, or null when Meda doesn't know them (an older event, or a deleted account). */
export async function getHostCard(db: Database, hostId: string, now: Date): Promise<HostCard | null> {
  if (!hostId) return null;
  const [profile] = await db
    .select({ name: userProfiles.name, createdAt: userProfiles.createdAt, pictureAt: profilePictures.updatedAt })
    .from(userProfiles)
    .leftJoin(profilePictures, eq(profilePictures.userId, userProfiles.userId))
    .where(eq(userProfiles.userId, hostId));
  if (!profile) return null;
  const [listed] = await db.select({ id: events.id }).from(events).where(publiclyHostedSql(hostId)).limit(1);

  return {
    name: profile.name,
    image: profile.pictureAt ? profilePictureUrl(hostId, profile.pictureAt.getTime()) : null,
    onMedaSince: profile.createdAt,
    // A partner's events count for the partner's card, not for the person who owns it.
    ...(await trackRecord(db, and(eq(events.organizerId, hostId), isNull(events.organizationId)) as SQL, now)),
    hasPublicProfile: listed !== undefined,
  };
}

/** The card for a partner's event (MED-18): the pitch or organization, not the person who owns it. */
export async function getPartnerHostCard(db: Database, organizationId: string, now: Date): Promise<HostCard | null> {
  const [partner] = await db
    .select({ name: organizations.name, createdAt: organizations.createdAt })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  if (!partner) return null;
  return { name: partner.name, image: null, onMedaSince: partner.createdAt, ...(await trackRecord(db, eq(events.organizationId, organizationId), now)), hasPublicProfile: false };
}
