import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { organizationInvites, organizationMembers, organizations, userProfiles, type OrganizationInviteRow, type OrganizationRow } from "@/lib/db/schema";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import type { OrganizationRole } from "@/lib/organizations/rules";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

export type PartnerOwner = { userId: string; name: string | null; email: string | null; joinedAt: Date };
export type PartnerInvite = { email: string; expiresAt: Date };
/** A partner as admins see it: the deal, plus its owner or the invite waiting for one. */
export type Partner = OrganizationRow & { owner: PartnerOwner | null; invite: PartnerInvite | null };

/** Partners with their owner and owner invite. A partner has at most one of each (see `sendOwnerInvite`). */
function selectPartners(db: Database) {
  return db
    .select({ organization: organizations, member: organizationMembers, profile: { name: userProfiles.name, email: userProfiles.email }, invite: organizationInvites })
    .from(organizations)
    .leftJoin(organizationMembers, and(eq(organizationMembers.organizationId, organizations.id), eq(organizationMembers.role, "owner")))
    .leftJoin(userProfiles, eq(userProfiles.userId, organizationMembers.userId))
    .leftJoin(organizationInvites, and(eq(organizationInvites.organizationId, organizations.id), eq(organizationInvites.role, "owner")));
}

type PartnerRow = Awaited<ReturnType<typeof selectPartners>>[number];

function toPartner({ organization, member, profile, invite }: PartnerRow): Partner {
  return {
    ...organization,
    owner: member ? { userId: member.userId, joinedAt: member.joinedAt, name: profile?.name ?? null, email: profile?.email ?? null } : null,
    invite: invite ? { email: invite.email, expiresAt: invite.expiresAt } : null,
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

/**
 * Whether Meda or Neon Auth knows an account with this address. Meda's own table misses people
 * who signed up before it existed; `neon_auth` is missing on local and test databases.
 */
export async function emailHasAccount(db: Database, email: string): Promise<boolean> {
  const [known] = await db
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(sql`lower(trim(${userProfiles.email})) = ${email}`)
    .limit(1);
  if (known) return true;
  // Asked separately: Postgres refuses to plan a query on a table that isn't there.
  const oneRow = sql`(select 1) as one_row`;
  const [auth] = await db.select({ exists: sql<boolean>`to_regclass('neon_auth."user"') is not null` }).from(oneRow);
  if (!auth.exists) return false;
  const [account] = await db
    .select({ exists: sql<boolean>`exists (select 1 from neon_auth."user" u where lower(u."email") = ${email})` })
    .from(oneRow);
  return account.exists;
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

export type Membership = { organizationId: string; organizationName: string; role: OrganizationRole; pausedAt: Date | null };

/** The partner this account belongs to, or null for a regular account. */
export async function findMembership(db: Database, userId: string): Promise<Membership | null> {
  const [row] = await db
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      role: organizationMembers.role,
      pausedAt: organizations.pausedAt,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(eq(organizationMembers.userId, userId));
  return row ?? null;
}
