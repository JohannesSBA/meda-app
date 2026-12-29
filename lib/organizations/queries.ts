import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { organizationInvites, organizationMembers, organizations, users, type OrganizationInviteRow, type OrganizationRow } from "@/lib/db/schema";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import type { Access } from "@/lib/organizations/rules";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

export type PartnerOwner = { userId: string; name: string; email: string; joinedAt: Date };
export type PartnerInvite = { email: string; sentAt: Date; expiresAt: Date };
/** A partner as admins see it: the deal, plus its owner or the invite waiting for one. */
export type Partner = OrganizationRow & { owner: PartnerOwner | null; invite: PartnerInvite | null };

/** Partners with their owner and owner invite. A partner has at most one of each (see `sendOwnerInvite`). */
function selectPartners(db: Database) {
  return db
    .select({ organization: organizations, member: organizationMembers, profile: { name: users.name, email: users.email }, invite: organizationInvites })
    .from(organizations)
    .leftJoin(organizationMembers, and(eq(organizationMembers.organizationId, organizations.id), eq(organizationMembers.role, "owner")))
    .leftJoin(users, eq(users.id, organizationMembers.userId))
    .leftJoin(organizationInvites, and(eq(organizationInvites.organizationId, organizations.id), eq(organizationInvites.role, "owner")));
}

type PartnerRow = Awaited<ReturnType<typeof selectPartners>>[number];

function toPartner({ organization, member, profile, invite }: PartnerRow): Partner {
  return {
    ...organization,
    owner: member && profile ? { userId: member.userId, joinedAt: member.joinedAt, name: profile.name, email: profile.email } : null,
    invite: invite ? { email: invite.email, sentAt: invite.createdAt, expiresAt: invite.expiresAt } : null,
  };
}

/** Partners a page at a time: those who owe money on `today` first, the longest overdue at the top. */
export async function listPartners(db: Database, { page, today }: { page: number; today: string }): Promise<Page<Partner>> {
  const { limit, offset } = pageWindow(page);
  const owes = sql`(${organizations.paidUntil} is null or ${organizations.paidUntil} < ${today})`;
  const rows = await selectPartners(db)
    .orderBy(sql`${owes} desc`, sql`${organizations.paidUntil} asc nulls last`, asc(organizations.name), asc(organizations.id))
    .limit(limit)
    .offset(offset);
  return toPage(rows.map(toPartner), page);
}

export async function getPartner(db: Database, organizationId: string): Promise<Partner | null> {
  const [row] = await selectPartners(db).where(eq(organizations.id, organizationId));
  return row ? toPartner(row) : null;
}

/** Holds the partner's row until the transaction ends. Everything that changes a partner takes this lock first. */
export async function lockOrganization(tx: Database, organizationId: string): Promise<OrganizationRow | null> {
  const [row] = await tx.select().from(organizations).where(eq(organizations.id, organizationId)).for("update");
  return row ?? null;
}

/** Whether someone has an account with this address, which must be in lower case like every stored one. */
export async function emailHasAccount(db: Database, email: string): Promise<boolean> {
  const [account] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  return Boolean(account);
}

export type Deal = Pick<OrganizationRow, "dealAmountSantim" | "dealPeriod" | "paidUntil">;

/** The deal as its owner may see it: without the admins' notes. */
export async function findDeal(db: Database, organizationId: string): Promise<Deal | null> {
  const [row] = await db
    .select({ dealAmountSantim: organizations.dealAmountSantim, dealPeriod: organizations.dealPeriod, paidUntil: organizations.paidUntil })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  return row ?? null;
}

/** What a member's change needs to know about their partner, with its row held until the transaction ends. */
export type LockedWorkspace = Access & { organizationId: string; pausedAt: Date | null; /** Null after an owner deleted their account. */ ownerId: string | null };

/**
 * The partner `userId` belongs to, or null for a regular account. A shared lock: members can work at
 * the same time, but an admin's pause waits for them, and they see it once it's saved.
 */
export async function lockWorkspace(tx: Database, userId: string): Promise<LockedWorkspace | null> {
  const membership = await findMembership(tx, userId);
  if (!membership) return null;
  const { organizationId } = membership;
  const [organization] = await tx.select({ pausedAt: organizations.pausedAt }).from(organizations).where(eq(organizations.id, organizationId)).for("share");
  // Read under the lock: the owner may have removed them meanwhile.
  const members = await tx.select().from(organizationMembers).where(eq(organizationMembers.organizationId, organizationId));
  const me = members.find((member) => member.userId === userId);
  if (!me) return null;
  return { organizationId, role: me.role, seesReports: me.seesReports, pausedAt: organization.pausedAt, ownerId: members.find((member) => member.role === "owner")?.userId ?? null };
}

export type InviteWithPartner = { invite: OrganizationInviteRow; organizationName: string };

export async function findInvite(db: Database, code: string): Promise<InviteWithPartner | null> {
  const [row] = await db
    .select({ invite: organizationInvites, organizationName: organizations.name })
    .from(organizationInvites)
    .innerJoin(organizations, eq(organizations.id, organizationInvites.organizationId))
    .where(eq(organizationInvites.codeHash, hashInviteCode(code)));
  return row ?? null;
}

/** Whether an invite that still works is waiting for this address, from any partner. */
export async function hasWaitingInvite(db: Database, { email, now }: { email: string; now: Date }): Promise<boolean> {
  const [invite] = await db
    .select({ email: organizationInvites.email })
    .from(organizationInvites)
    .where(and(eq(organizationInvites.email, email.toLowerCase()), gt(organizationInvites.expiresAt, now)));
  return invite !== undefined;
}

export type Membership = Access & { organizationId: string; organizationName: string; pausedAt: Date | null };

/** The partner this account belongs to, or null for a regular account. */
export async function findMembership(db: Database, userId: string): Promise<Membership | null> {
  const [row] = await db
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      role: organizationMembers.role,
      seesReports: organizationMembers.seesReports,
      pausedAt: organizations.pausedAt,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(eq(organizationMembers.userId, userId));
  return row ?? null;
}

/** The partner `userId` owns, locked, or null when they don't own one. */
export async function lockOwned(tx: Database, userId: string): Promise<OrganizationRow | null> {
  const membership = await findMembership(tx, userId);
  if (membership?.role !== "owner") return null;
  return lockOrganization(tx, membership.organizationId);
}
