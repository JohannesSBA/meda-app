import { and, desc, eq, exists, gt, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { organizationMembers, sessions, users } from "@/lib/db/schema";
import { DEVICE_LIMITS } from "@/lib/limits/rules";

export type SignedInDevice = { id: string; device: string | null; lastSeenAt: Date };

/** The person's own sign-ins that still work. An admin viewing Meda as them isn't one of their devices. */
const ownDevices = (userId: string, now: Date) => and(eq(sessions.userId, userId), isNull(sessions.impersonatedBy), gt(sessions.expiresAt, now));

/** Where the person is signed in, the one used last first. */
export async function listDevices(db: Database, { userId, now }: { userId: string; now: Date }): Promise<SignedInDevice[]> {
  return db
    .select({ id: sessions.id, device: sessions.device, lastSeenAt: sessions.lastSeenAt })
    .from(sessions)
    .where(ownDevices(userId, now))
    .orderBy(desc(sessions.lastSeenAt), desc(sessions.createdAt), sessions.id);
}

/** How many devices this person can be signed in on at once. */
export async function deviceLimitFor(db: Database, userId: string): Promise<number> {
  const [person] = await db
    .select({ role: users.role, member: organizationMembers.userId })
    .from(users)
    .leftJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .where(eq(users.id, userId));
  if (person?.role === "admin") return DEVICE_LIMITS.admin;
  return person?.member ? DEVICE_LIMITS.partner : DEVICE_LIMITS.regular;
}

/**
 * After a sign-in, signs out the devices that went longest without use until the person is within
 * their limit, never the new one: a lost phone must not lock anyone out. Returns what was signed
 * out. The person's row is locked, so of two sign-ins at once the second sees the first.
 */
export async function keepWithinDeviceLimit(db: Database, { token, now }: { token: string; now: Date }): Promise<SignedInDevice[]> {
  return db.transaction(async (tx) => {
    const [current] = await tx.select({ id: sessions.id, userId: sessions.userId }).from(sessions).where(eq(sessions.token, token));
    if (!current) return [];
    await tx.select({ id: users.id }).from(users).where(eq(users.id, current.userId)).for("no key update");
    const devices = await listDevices(tx, { userId: current.userId, now });
    // While this one waited for the lock, another sign-in may have signed it out.
    if (!devices.some(({ id }) => id === current.id)) return [];
    const others = devices.filter(({ id }) => id !== current.id);
    const extra = others.slice((await deviceLimitFor(tx, current.userId)) - 1);
    if (extra.length > 0) await tx.delete(sessions).where(inArray(sessions.id, extra.map(({ id }) => id)));
    return extra;
  });
}

/** Signs the person out on one of their other devices, or with no `deviceId` on all of them. */
export async function signOutDevices(db: Database, { userId, currentId, deviceId, now }: { userId: string; currentId: string; deviceId?: string; now: Date }): Promise<void> {
  await db.delete(sessions).where(and(ownDevices(userId, now), ne(sessions.id, currentId), deviceId === undefined ? undefined : eq(sessions.id, deviceId)));
}

/** Signs a staff member out everywhere, if `ownerId` owns the partner they work for. */
export async function signOutStaffMember(db: Database, { ownerId, userId, now }: { ownerId: string; userId: string; now: Date }): Promise<{ ok: true } | { ok: false; reason: "not-owner" }> {
  const [owned] = await db
    .select({ id: organizationMembers.organizationId })
    .from(organizationMembers)
    .where(and(eq(organizationMembers.userId, ownerId), eq(organizationMembers.role, "owner")));
  if (!owned) return { ok: false, reason: "not-owner" };
  const isTheirStaff = exists(
    db
      .select({ one: sql`1` })
      .from(organizationMembers)
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, owned.id), eq(organizationMembers.role, "staff"))),
  );
  await db.delete(sessions).where(and(ownDevices(userId, now), isTheirStaff));
  return { ok: true };
}

/** How long a device can be used before Meda notes it again: often enough to tell which is quietest, without a write on every page. */
export const SEEN_EVERY_MINUTES = 10;

const noteAgainBefore = (now: Date) => new Date(now.getTime() - SEEN_EVERY_MINUTES * 60_000);

export function isDueToNote(lastSeenAt: Date, now: Date): boolean {
  return lastSeenAt < noteAgainBefore(now);
}

/** Notes that the session is in use, unless another request just did. */
export async function noteSeen(db: Database, { sessionId, now }: { sessionId: string; now: Date }): Promise<void> {
  await db.update(sessions).set({ lastSeenAt: now }).where(and(eq(sessions.id, sessionId), lt(sessions.lastSeenAt, noteAgainBefore(now))));
}
