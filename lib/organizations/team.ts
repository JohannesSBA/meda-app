import { and, asc, eq, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { organizationInvites, organizationMembers, users } from "@/lib/db/schema";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { insertInvite, refusingTakenEmail, type Refused, type SentInvite } from "@/lib/organizations/changes";
import { emailHasAccount, lockOwned } from "@/lib/organizations/queries";
import { TEAM_MAX, type Access, type StaffAccess } from "@/lib/organizations/rules";
import { saveSecurityEvent } from "@/lib/security-log/queries";

/** A partner's staff (MED-18) and their roles (MED-64): only its owner invites, changes and removes them. Each change locks the organization row first. */

export type TeamMember = Access & { userId: string; name: string; email: string; joinedAt: Date };
export type StaffInvite = StaffAccess & { id: string; email: string; expiresAt: Date };

const isStaff = ne(organizationMembers.role, "owner");
const isStaffInvite = ne(organizationInvites.role, "owner");

/** Everyone in the partner, the owner first, and the staff invites still waiting. At most TEAM_MAX in all. */
export async function listTeam(db: Database, organizationId: string): Promise<{ members: TeamMember[]; invites: StaffInvite[] }> {
  const members = await db
    .select({
      userId: organizationMembers.userId,
      role: organizationMembers.role,
      seesReports: organizationMembers.seesReports,
      name: users.name,
      email: users.email,
      joinedAt: organizationMembers.joinedAt,
    })
    .from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .where(eq(organizationMembers.organizationId, organizationId))
    .orderBy(sql`${organizationMembers.role} <> 'owner'`, asc(organizationMembers.joinedAt), asc(organizationMembers.userId));
  const invites = await db
    .select({ id: organizationInvites.id, email: organizationInvites.email, role: organizationInvites.role, seesReports: organizationInvites.seesReports, expiresAt: organizationInvites.expiresAt })
    .from(organizationInvites)
    .where(and(eq(organizationInvites.organizationId, organizationId), isStaffInvite))
    .orderBy(asc(organizationInvites.createdAt), asc(organizationInvites.id));
  return { members, invites: invites as StaffInvite[] };
}

type InvitedStaff = { ok: true; invite: SentInvite };
type InviteStaffRefusal = "not-owner" | "feature-disabled" | "email-used" | "email-invited" | "team-full";

/** Invites someone as staff, or sends a new link, with the role picked now, to an address already waiting. The old link stops working. */
export async function inviteStaff(
  db: Database,
  { ownerId, email, access, now }: { ownerId: string; email: string; access: StaffAccess; now: Date },
): Promise<InvitedStaff | Refused<InviteStaffRefusal>> {
  return refusingTakenEmail<InvitedStaff, InviteStaffRefusal>(() =>
    db.transaction(async (tx) => {
      if (!(await readFeatureFlag(tx, "partner_workspace"))) return { ok: false, reason: "feature-disabled" };
      const organization = await lockOwned(tx, ownerId);
      if (!organization) return { ok: false, reason: "not-owner" };
      const organizationId = organization.id;
      const { members, invites } = await listTeam(tx, organizationId);
      const [waiting] = await tx
        .select()
        .from(organizationInvites)
        .where(and(eq(organizationInvites.organizationId, organizationId), isStaffInvite, eq(organizationInvites.email, email)));
      if (!waiting && members.length + invites.length >= TEAM_MAX) return { ok: false, reason: "team-full" };
      // They may have signed up from the first link without accepting yet, so only a new address is checked.
      if (!waiting && (await emailHasAccount(tx, email))) return { ok: false, reason: "email-used" };
      if (waiting) await tx.delete(organizationInvites).where(eq(organizationInvites.id, waiting.id));
      const code = await insertInvite(tx, { organizationId, email, access, firstInvitedAt: waiting?.createdAt ?? now, now });
      return { ok: true, invite: { email, code, organizationName: organization.name } };
    }),
  );
}

/** Withdraws a staff invite: its link stops working. Fine to repeat. */
export async function withdrawStaffInvite(db: Database, { ownerId, inviteId }: { ownerId: string; inviteId: string }): Promise<{ ok: true } | Refused<"not-owner">> {
  return db.transaction(async (tx) => {
    const organization = await lockOwned(tx, ownerId);
    if (!organization) return { ok: false, reason: "not-owner" };
    await tx
      .delete(organizationInvites)
      .where(and(eq(organizationInvites.id, inviteId), eq(organizationInvites.organizationId, organization.id), isStaffInvite));
    return { ok: true };
  });
}

/** Gives someone on the staff another role. It counts from their next click, and never changes the owner. */
export async function changeStaffAccess(
  db: Database,
  { ownerId, userId, access, now }: { ownerId: string; userId: string; access: StaffAccess; now: Date },
): Promise<{ ok: true } | Refused<"not-owner" | "gone">> {
  return db.transaction(async (tx) => {
    const organization = await lockOwned(tx, ownerId);
    if (!organization) return { ok: false, reason: "not-owner" };
    const them = and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organization.id), isStaff);
    const [current] = await tx.select({ role: organizationMembers.role, seesReports: organizationMembers.seesReports }).from(organizationMembers).where(them);
    if (!current) return { ok: false, reason: "gone" };
    if (current.role === access.role && current.seesReports === access.seesReports) return { ok: true };
    await tx.update(organizationMembers).set(access).where(them);
    await saveSecurityEvent(tx, { kind: "staff-role", userId, now });
    return { ok: true };
  });
}

/** Takes someone off the staff. Their account stays, as a regular one; the events they added stay with the partner. */
export async function removeStaff(db: Database, { ownerId, userId }: { ownerId: string; userId: string }): Promise<{ ok: true } | Refused<"not-owner">> {
  return db.transaction(async (tx) => {
    const organization = await lockOwned(tx, ownerId);
    if (!organization) return { ok: false, reason: "not-owner" };
    const removed = await tx
      .delete(organizationMembers)
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organization.id), isStaff))
      .returning({ userId: organizationMembers.userId });
    if (removed.length > 0) await saveSecurityEvent(tx, { kind: "staff-removed", userId, now: new Date() });
    return { ok: true };
  });
}
