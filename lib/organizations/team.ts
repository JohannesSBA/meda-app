import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { organizationInvites, organizationMembers, users, type OrganizationRow } from "@/lib/db/schema";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { insertInvite, refusingTakenEmail, type Refused, type SentInvite } from "@/lib/organizations/changes";
import { emailHasAccount, findMembership, lockOrganization } from "@/lib/organizations/queries";
import { TEAM_MAX, type OrganizationRole } from "@/lib/organizations/rules";
import { saveSecurityEvent } from "@/lib/security-log/queries";

/** A partner's staff (MED-18): only its owner invites and removes them. Each change locks the organization row first. */

export type TeamMember = { userId: string; role: OrganizationRole; name: string; email: string; joinedAt: Date };
export type StaffInvite = { id: string; email: string; expiresAt: Date };

/** Everyone in the partner, the owner first, and the staff invites still waiting. At most TEAM_MAX in all. */
export async function listTeam(db: Database, organizationId: string): Promise<{ members: TeamMember[]; invites: StaffInvite[] }> {
  const members = await db
    .select({
      userId: organizationMembers.userId,
      role: organizationMembers.role,
      name: users.name,
      email: users.email,
      joinedAt: organizationMembers.joinedAt,
    })
    .from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .where(eq(organizationMembers.organizationId, organizationId))
    .orderBy(sql`${organizationMembers.role} <> 'owner'`, asc(organizationMembers.joinedAt), asc(organizationMembers.userId));
  const invites = await db
    .select({ id: organizationInvites.id, email: organizationInvites.email, expiresAt: organizationInvites.expiresAt })
    .from(organizationInvites)
    .where(and(eq(organizationInvites.organizationId, organizationId), eq(organizationInvites.role, "staff")))
    .orderBy(asc(organizationInvites.createdAt), asc(organizationInvites.id));
  return { members, invites };
}

/** The partner `userId` owns, locked, or null when they don't own one. */
async function lockOwned(tx: Database, userId: string): Promise<OrganizationRow | null> {
  const membership = await findMembership(tx, userId);
  if (membership?.role !== "owner") return null;
  return lockOrganization(tx, membership.organizationId);
}

type InvitedStaff = { ok: true; invite: SentInvite };
type InviteStaffRefusal = "not-owner" | "feature-disabled" | "email-used" | "email-invited" | "team-full";

/** Invites someone as staff, or sends a new link to an address already waiting. The old link stops working. */
export async function inviteStaff(
  db: Database,
  { ownerId, email, now }: { ownerId: string; email: string; now: Date },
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
        .where(and(eq(organizationInvites.organizationId, organizationId), eq(organizationInvites.role, "staff"), eq(organizationInvites.email, email)));
      if (!waiting && members.length + invites.length >= TEAM_MAX) return { ok: false, reason: "team-full" };
      // They may have signed up from the first link without accepting yet, so only a new address is checked.
      if (!waiting && (await emailHasAccount(tx, email))) return { ok: false, reason: "email-used" };
      if (waiting) await tx.delete(organizationInvites).where(eq(organizationInvites.id, waiting.id));
      const code = await insertInvite(tx, { organizationId, email, role: "staff", firstInvitedAt: waiting?.createdAt ?? now, now });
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
      .where(and(eq(organizationInvites.id, inviteId), eq(organizationInvites.organizationId, organization.id), eq(organizationInvites.role, "staff")));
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
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organization.id), eq(organizationMembers.role, "staff")))
      .returning({ userId: organizationMembers.userId });
    if (removed.length > 0) await saveSecurityEvent(tx, { kind: "staff-removed", userId, now: new Date() });
    return { ok: true };
  });
}
