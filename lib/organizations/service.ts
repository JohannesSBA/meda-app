import "server-only";
import { appUrl } from "@/lib/app-url";
import { getDb } from "@/lib/db/client";
import { appEmailSender } from "@/lib/email/app-sender";
import { reportError, withErrorReporting } from "@/lib/errors";
import { featureEnabled } from "@/lib/feature-flags/service";
import {
  acceptInvite,
  createPartner,
  editDeal,
  recordDealPayment,
  replaceOwnerInvite,
  setPartnerPaused,
  type SentInvite,
} from "@/lib/organizations/changes";
import { inviteEmail } from "@/lib/organizations/emails";
import type { DealInput } from "@/lib/organizations/partner-form";
import { findInvite, findMembership, getPartner, listPartners } from "@/lib/organizations/queries";
import { decideInvite, type InviteDecision, type InviteUser, type OrganizationRole } from "@/lib/organizations/rules";
import { findSetups } from "@/lib/organizations/setup";
import { partnerInviteCode, partnerInvitePath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";
import { isUuid } from "@/lib/uuid";

/** Partner accounts for the screens and actions (MED-17). Admin functions expect `adminId` to be checked by the caller. */

/** Emails the link. False when it didn't go out, so whoever invited them can send it again; the invite is saved either way. */
export async function emailInvite(senderId: string, role: OrganizationRole, { email, code, organizationName }: SentInvite): Promise<boolean> {
  const send = appEmailSender();
  if (!send) return false;
  try {
    await send(inviteEmail({ to: email, role, organizationName, link: appUrl(partnerInvitePath(code)) }));
    return true;
  } catch (error) {
    await reportError(error, { operation: "organizations.invite_email", userId: senderId });
    return false;
  }
}

/** Partners for the admin list, and whether new ones can be added. */
export const loadPartners = withErrorReporting(
  ({ page }: { page: number; now: Date }) => ({ operation: "organizations.admin_list", details: { page } }),
  async ({ page, now }: { page: number; now: Date }) => {
    const db = getDb();
    const [partners, isOpen] = await Promise.all([listPartners(db, { page, today: addisAbabaDate(now) }), featureEnabled("partner_workspace", db)]);
    return { partners, setups: await findSetups(db, partners.items.map(({ id }) => id)), isOpen };
  },
);

export const loadPartner = withErrorReporting(
  (organizationId: string) => ({ operation: "organizations.admin_detail", details: { organizationId } }),
  async (organizationId: string) => {
    if (!isUuid(organizationId)) return null;
    const [partner, setups] = await Promise.all([getPartner(getDb(), organizationId), findSetups(getDb(), [organizationId])]);
    const setup = setups.get(organizationId);
    return partner && setup ? { ...partner, setup } : null;
  },
);

export const addPartner = withErrorReporting(
  ({ adminId }: { adminId: string; input: DealInput & { email: string }; now: Date }) => ({ operation: "organizations.create", userId: adminId }),
  async (request: { adminId: string; input: DealInput & { email: string }; now: Date }) => {
    const result = await createPartner(getDb(), request);
    return result.ok ? { ok: true as const, organizationId: result.organizationId, emailed: await emailInvite(request.adminId, "owner", result.invite) } : result;
  },
);

type OwnerInvite = { adminId: string; organizationId: string; seen: string; email: string; now: Date };

export const inviteOwner = withErrorReporting(
  ({ adminId, organizationId }: OwnerInvite) => ({ operation: "organizations.invite_owner", userId: adminId, details: { organizationId } }),
  async (request: OwnerInvite) => {
    if (!isUuid(request.organizationId)) return { ok: false as const, reason: "no-partner" as const };
    const result = await replaceOwnerInvite(getDb(), request);
    return result.ok ? { ok: true as const, emailed: await emailInvite(request.adminId, "owner", result.invite) } : result;
  },
);

type PartnerChange =
  | { kind: "edit"; input: DealInput }
  | { kind: "payment" }
  | { kind: "pause" }
  | { kind: "resume" };
type PartnerChangeRequest = { adminId: string; organizationId: string; seen: string; change: PartnerChange; now: Date };

/** Edits the deal, records a payment, or pauses or resumes the partner. `seen`, here and in `inviteOwner`, is the `updatedAt` on the admin's page. */
export const changePartner = withErrorReporting(
  ({ adminId, organizationId, change }: PartnerChangeRequest) => ({
    operation: "organizations.change",
    userId: adminId,
    details: { organizationId, change: change.kind },
  }),
  async ({ change, ...request }: PartnerChangeRequest) => {
    if (!isUuid(request.organizationId)) return { ok: false as const, reason: "no-partner" as const };
    const db = getDb();
    switch (change.kind) {
      case "edit":
        return editDeal(db, { ...request, input: change.input });
      case "payment":
        return recordDealPayment(db, { ...request, today: addisAbabaDate(request.now) });
      case "pause":
      case "resume":
        return setPartnerPaused(db, { ...request, paused: change.kind === "pause" });
    }
  },
);

export type PartnerInviteView =
  | { state: Exclude<InviteDecision, "expired">; organizationName: string; email: string; role: OrganizationRole }
  | { state: "expired"; organizationName: string; role: OrganizationRole }
  | { state: "invalid" | "closed" }
  | { state: "accepted"; organizationName: string };

/** What an invite link shows to whoever opened it. */
export const loadPartnerInvite = withErrorReporting(
  ({ user }: { code: string; user: (InviteUser & { id: string }) | null; now: Date }) => ({ operation: "organizations.invite_view", userId: user?.id }),
  async ({ code, user, now }: { code: string; user: (InviteUser & { id: string }) | null; now: Date }): Promise<PartnerInviteView> => {
    const db = getDb();
    const membership = user ? await findMembership(db, user.id) : null;
    if (membership) return { state: "accepted", organizationName: membership.organizationName };
    if (!(await featureEnabled("partner_workspace", db))) return { state: "closed" };
    const found = await findInvite(db, code);
    if (!found) return { state: "invalid" };
    const state = decideInvite({ invite: found.invite, user, now });
    const { organizationName, invite } = found;
    if (state === "expired") return { state, organizationName, role: invite.role };
    return { state, organizationName, email: invite.email, role: invite.role };
  },
);

/** The invite someone is signing up for, from the page they return to afterwards (MED-85). Null when it isn't an invite, or no longer works. */
export async function loadInviteOnTheWay(returnTo: string | null, now: Date) {
  const code = partnerInviteCode(returnTo);
  const view = code ? await loadPartnerInvite({ code, user: null, now }) : null;
  return view?.state === "sign-up" ? view : null;
}

export const acceptPartnerInvite = withErrorReporting(
  ({ user }: { code: string; user: InviteUser & { id: string }; now: Date }) => ({ operation: "organizations.accept_invite", userId: user.id }),
  (request: { code: string; user: InviteUser & { id: string }; now: Date }) => acceptInvite(getDb(), request),
);
