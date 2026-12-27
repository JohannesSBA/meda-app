import { and, eq, lte } from "drizzle-orm";
import { recordAdminAction } from "@/lib/admin/queries";
import type { Database } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import { events, organizationInvites, organizationMembers, organizations } from "@/lib/db/schema";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { formatEtb } from "@/lib/format";
import { hashInviteCode, newInviteCode } from "@/lib/organizations/invite-code";
import type { DealInput } from "@/lib/organizations/partner-form";
import { emailHasAccount, findInvite, findMembership, lockOrganization } from "@/lib/organizations/queries";
import { decideInvite, INVITE_DAYS, nextPaidUntil, type InviteDecision, type InviteUser, type Access, type OrganizationRole } from "@/lib/organizations/rules";
import { saveSecurityEvent } from "@/lib/security-log/queries";

/**
 * Every change to a partner (MED-17), each in one transaction with its admin log entry. The
 * organization row is always locked before its invites and members, so two changes can't deadlock.
 * Callers have checked that `adminId` is an admin.
 */

export type Refused<Reason extends string> = { ok: false; reason: Reason };
type EmailRefusal = "email-used" | "email-invited";
/** What to email: the code itself is not stored. */
export type SentInvite = { email: string; code: string; organizationName: string };

const OWNER: Access = { role: "owner", seesReports: false };
const EMAIL_INDEX = "organization_invites_email_idx";

/** Stores an invite and returns its code. `firstInvitedAt` keeps the date when the same address is invited again. */
export async function insertInvite(
  tx: Database,
  { organizationId, email, access, firstInvitedAt, now }: { organizationId: string; email: string; access: Access; firstInvitedAt: Date; now: Date },
): Promise<string> {
  // An expired invite from another partner shouldn't hold on to the address.
  await tx.delete(organizationInvites).where(and(eq(organizationInvites.email, email), lte(organizationInvites.expiresAt, now)));
  const code = newInviteCode();
  await tx.insert(organizationInvites).values({
    organizationId,
    email,
    ...access,
    codeHash: hashInviteCode(code),
    createdAt: firstInvitedAt,
    expiresAt: new Date(now.getTime() + INVITE_DAYS * 24 * 60 * 60 * 1000),
  });
  return code;
}

/** Turns "this address already has an invite", which the unique index decides, into an answer. */
export async function refusingTakenEmail<Ok, Reason extends string>(change: () => Promise<Ok | Refused<Reason>>): Promise<Ok | Refused<Reason | "email-invited">> {
  try {
    return await change();
  } catch (error) {
    if (isUniqueViolation(error, EMAIL_INDEX)) return { ok: false, reason: "email-invited" };
    throw error;
  }
}

type SeenPartner = { adminId: string; organizationId: string; /** The partner's `updatedAt` on the admin's screen. */ seen: string; now: Date };

/** Locks the partner, or says why it can't be changed: gone, or changed since the admin's page loaded. */
async function lockSeen(tx: Database, { organizationId, seen }: SeenPartner) {
  const organization = await lockOrganization(tx, organizationId);
  if (!organization) return { ok: false, reason: "no-partner" } as const;
  if (organization.updatedAt.toISOString() !== seen) return { ok: false, reason: "changed" } as const;
  return { ok: true, organization } as const;
}

type CreatedPartner = { ok: true; organizationId: string; invite: SentInvite };

export async function createPartner(
  db: Database,
  { adminId, input: { email, ...deal }, now }: { adminId: string; input: DealInput & { email: string }; now: Date },
): Promise<CreatedPartner | Refused<EmailRefusal | "feature-disabled">> {
  return refusingTakenEmail<CreatedPartner, EmailRefusal | "feature-disabled">(() =>
    db.transaction(async (tx) => {
      if (!(await readFeatureFlag(tx, "partner_workspace"))) return { ok: false, reason: "feature-disabled" };
      if (await emailHasAccount(tx, email)) return { ok: false, reason: "email-used" };
      const [{ id }] = await tx
        .insert(organizations)
        .values({ ...deal, createdAt: now, updatedAt: now })
        .returning({ id: organizations.id });
      const code = await insertInvite(tx, { organizationId: id, email, access: OWNER, firstInvitedAt: now, now });
      await recordAdminAction(tx, { adminId, action: "create_partner", targetKind: "organization", targetId: id, targetLabel: deal.name, now });
      return { ok: true, organizationId: id, invite: { email, code, organizationName: deal.name } };
    }),
  );
}

type ReplacedInvite = { ok: true; invite: SentInvite };
type InviteRefusal = EmailRefusal | "feature-disabled" | "no-partner" | "changed" | "has-owner";

/** Invites an owner, or sends a new link to replace the one waiting. The old link stops working. */
export async function replaceOwnerInvite(
  db: Database,
  change: SeenPartner & { email: string },
): Promise<ReplacedInvite | Refused<InviteRefusal>> {
  const { adminId, organizationId, email, now } = change;
  return refusingTakenEmail<ReplacedInvite, InviteRefusal>(() =>
    db.transaction(async (tx) => {
      if (!(await readFeatureFlag(tx, "partner_workspace"))) return { ok: false, reason: "feature-disabled" };
      const locked = await lockSeen(tx, change);
      if (!locked.ok) return locked;
      const { organization } = locked;
      const isOwner = and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.role, "owner"));
      const owners = await tx.select({ userId: organizationMembers.userId }).from(organizationMembers).where(isOwner);
      if (owners.length > 0) return { ok: false, reason: "has-owner" };

      const isWaiting = and(eq(organizationInvites.organizationId, organizationId), eq(organizationInvites.role, "owner"));
      const [waiting] = await tx.select().from(organizationInvites).where(isWaiting);
      const sameAddress = waiting?.email === email;
      // They may have signed up from the first link without accepting yet, so only a new address is checked.
      if (!sameAddress && (await emailHasAccount(tx, email))) return { ok: false, reason: "email-used" };
      await tx.delete(organizationInvites).where(isWaiting);
      const code = await insertInvite(tx, { organizationId, email, access: OWNER, firstInvitedAt: sameAddress ? waiting.createdAt : now, now });
      // Another admin's page still shows the old invite; moving the version stops it replacing this one.
      await tx.update(organizations).set({ updatedAt: now }).where(eq(organizations.id, organizationId));
      await recordAdminAction(tx, { adminId, action: "invite_partner_owner", targetKind: "organization", targetId: organizationId, targetLabel: organization.name, now });
      return { ok: true, invite: { email, code, organizationName: organization.name } };
    }),
  );
}

export type PartnerChangeResult = { ok: true } | Refused<"no-partner" | "changed">;

function describeDeal({ dealAmountSantim, dealPeriod, paidUntil }: DealInput): string {
  return `${formatEtb(dealAmountSantim)} a ${dealPeriod}, paid until ${paidUntil ?? "not set"}`;
}

export async function editDeal(db: Database, change: SeenPartner & { input: DealInput }): Promise<PartnerChangeResult> {
  const { adminId, organizationId, input, now } = change;
  return db.transaction(async (tx) => {
    const locked = await lockSeen(tx, change);
    if (!locked.ok) return locked;
    await tx.update(organizations).set({ ...input, updatedAt: now }).where(eq(organizations.id, organizationId));
    await recordAdminAction(tx, {
      adminId,
      action: "edit_partner",
      targetKind: "organization",
      targetId: organizationId,
      targetLabel: input.name,
      reason: `${describeDeal(locked.organization)} → ${describeDeal(input)}`,
      now,
    });
    return { ok: true };
  });
}

/** Records one payment that arrived outside Meda: the deal is paid up for one more period. */
export async function recordDealPayment(db: Database, change: SeenPartner & { today: string }): Promise<PartnerChangeResult> {
  const { adminId, organizationId, today, now } = change;
  return db.transaction(async (tx) => {
    const locked = await lockSeen(tx, change);
    if (!locked.ok) return locked;
    const { name, dealAmountSantim, dealPeriod, paidUntil } = locked.organization;
    const until = nextPaidUntil(paidUntil, dealPeriod, today);
    await tx.update(organizations).set({ paidUntil: until, updatedAt: now }).where(eq(organizations.id, organizationId));
    await recordAdminAction(tx, {
      adminId,
      action: "record_partner_payment",
      targetKind: "organization",
      targetId: organizationId,
      targetLabel: name,
      reason: `${formatEtb(dealAmountSantim)}, paid until ${until}`,
      now,
    });
    return { ok: true };
  });
}

export async function setPartnerPaused(db: Database, change: SeenPartner & { paused: boolean }): Promise<PartnerChangeResult> {
  const { adminId, organizationId, paused, now } = change;
  return db.transaction(async (tx) => {
    const locked = await lockSeen(tx, change);
    if (!locked.ok) return locked;
    // Already so, for example after a double click on an old page: nothing to do or log.
    if ((locked.organization.pausedAt !== null) === paused) return { ok: true };
    await tx.update(organizations).set({ pausedAt: paused ? now : null, updatedAt: now }).where(eq(organizations.id, organizationId));
    await recordAdminAction(tx, {
      adminId,
      action: paused ? "pause_partner" : "resume_partner",
      targetKind: "organization",
      targetId: organizationId,
      targetLabel: locked.organization.name,
      now,
    });
    return { ok: true };
  });
}

/**
 * A new owner takes over the partner's events from one who deleted their account: the owner is the
 * organizer, who hears about payments and gets paid. Locks them in id order, as everywhere.
 */
async function handEventsToOwner(tx: Database, { organizationId, ownerId }: { organizationId: string; ownerId: string }): Promise<void> {
  await tx.select({ id: events.id }).from(events).where(eq(events.organizationId, organizationId)).orderBy(events.id).for("update");
  await tx.update(events).set({ organizerId: ownerId }).where(eq(events.organizationId, organizationId));
}

export type AcceptRefusal = Exclude<InviteDecision, "ready" | "sign-up"> | "invalid" | "already-partner" | "feature-disabled";

/** Makes the signed-in person the partner's owner (or staff, with the role they were invited to) and uses up the invite. */
export async function acceptInvite(
  db: Database,
  { code, user, now }: { code: string; user: InviteUser & { id: string }; now: Date },
): Promise<{ ok: true; organizationId: string; role: OrganizationRole } | Refused<AcceptRefusal>> {
  return db.transaction(async (tx) => {
    if (!(await readFeatureFlag(tx, "partner_workspace"))) return { ok: false, reason: "feature-disabled" };
    if (await findMembership(tx, user.id)) return { ok: false, reason: "already-partner" };
    const found = await findInvite(tx, code);
    if (!found) return { ok: false, reason: "invalid" };
    // Read again under the partner's lock: it may have been replaced or used meanwhile.
    await lockOrganization(tx, found.invite.organizationId);
    const invite = (await findInvite(tx, code))?.invite;
    if (!invite) return { ok: false, reason: "invalid" };
    const decision = decideInvite({ invite, user, now });
    if (decision === "sign-up") throw new Error("decideInvite asked a signed-in person to sign up");
    if (decision !== "ready") return { ok: false, reason: decision };

    await tx.insert(organizationMembers).values({ userId: user.id, organizationId: invite.organizationId, role: invite.role, seesReports: invite.seesReports, joinedAt: now });
    await tx.delete(organizationInvites).where(eq(organizationInvites.id, invite.id));
    if (invite.role !== "owner") await saveSecurityEvent(tx, { kind: "staff-added", userId: user.id, now });
    if (invite.role === "owner") await handEventsToOwner(tx, { organizationId: invite.organizationId, ownerId: user.id });
    return { ok: true, organizationId: invite.organizationId, role: invite.role };
  });
}
