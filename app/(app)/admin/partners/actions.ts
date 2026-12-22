"use server";

import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import type { PartnerNotice } from "@/lib/admin-partners-copy";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { parseDeal, parseEmailField, parseNewPartner, partnerValues, type PartnerErrors, type PartnerFormError, type PartnerFormState } from "@/lib/organizations/partner-form";
import { addPartner, changePartner, inviteOwner } from "@/lib/organizations/service";
import { ADMIN_ROUTES, adminPartnerPath } from "@/lib/routes";

/** The signed-in admin's id; anyone else, signed out too, gets the same 404 as a page that doesn't exist. */
async function requireAdminId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user || !(await isAdmin(user.id))) notFound();
  return user.id;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function showPartner(organizationId: string, notice: PartnerNotice): never {
  redirect(`${adminPartnerPath(organizationId)}?${new URLSearchParams({ notice })}`);
}

/** The form again, with what was typed and why it was refused. */
function refuse(formData: FormData, formError: PartnerFormError, errors: PartnerErrors = {}): PartnerFormState {
  return { formError, errors, values: partnerValues(formData) };
}

type InviteRefusal = "email-used" | "email-invited" | Exclude<PartnerFormError, "fields">;

function refuseInvite(formData: FormData, reason: InviteRefusal): PartnerFormState {
  return reason === "email-used" || reason === "email-invited" ? refuse(formData, "fields", { email: reason }) : refuse(formData, reason);
}

/** Adds the partner, emails its owner the invite, then opens its page. Admins only. */
export const addPartnerAction = withErrorReporting(
  { operation: "admin.partner_add" },
  async (_previous: PartnerFormState, formData: FormData): Promise<PartnerFormState> => {
    const adminId = await requireAdminId();
    const parsed = parseNewPartner(formData);
    if (!parsed.ok) return refuse(formData, "fields", parsed.errors);
    const result = await addPartner({ adminId, input: parsed.input, now: new Date() });
    if (!result.ok) return refuseInvite(formData, result.reason);
    showPartner(result.organizationId, result.emailed ? "created" : "created-no-email");
  },
);

/** Saves the deal. `organizationId` and `seen` (the partner's `updatedAt`) are bound by the page. */
export const editPartnerAction = withErrorReporting(
  { operation: "admin.partner_edit" },
  async (organizationId: string, seen: string, _previous: PartnerFormState, formData: FormData): Promise<PartnerFormState> => {
    const adminId = await requireAdminId();
    const parsed = parseDeal(formData);
    if (!parsed.ok) return refuse(formData, "fields", parsed.errors);
    const result = await changePartner({ adminId, organizationId, seen, change: { kind: "edit", input: parsed.input }, now: new Date() });
    if (!result.ok) return refuse(formData, result.reason);
    showPartner(organizationId, "saved");
  },
);

/** Invites an owner, or replaces the invite that is waiting. `organizationId` and `seen` are bound by the page. Admins only. */
export const inviteOwnerAction = withErrorReporting(
  { operation: "admin.partner_invite" },
  async (organizationId: string, seen: string, _previous: PartnerFormState, formData: FormData): Promise<PartnerFormState> => {
    const adminId = await requireAdminId();
    const email = parseEmailField(formData);
    if (!email.ok) return refuse(formData, "fields", email.errors);
    const result = await inviteOwner({ adminId, organizationId, seen, email: email.input, now: new Date() });
    if (!result.ok) return refuseInvite(formData, result.reason);
    showPartner(organizationId, result.emailed ? "invited" : "invited-no-email");
  },
);

const CHANGES = { payment: "paid", pause: "paused", resume: "resumed" } as const satisfies Record<string, PartnerNotice>;

/** The one-button changes: record a payment, pause, resume. Admins only. */
export const changePartnerAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.partner_change", details: { organizationId: formData.get("organizationId"), change: formData.get("change") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    const organizationId = field(formData, "organizationId");
    const kind = (Object.keys(CHANGES) as (keyof typeof CHANGES)[]).find((known) => known === field(formData, "change"));
    if (!kind) throw new Error("changePartnerAction got a change it doesn't know");
    const result = await changePartner({ adminId, organizationId, seen: field(formData, "seen"), change: { kind }, now: new Date() });
    if (!result.ok && result.reason === "no-partner") redirect(`${ADMIN_ROUTES.partners}?${new URLSearchParams({ notice: "no-partner" })}`);
    showPartner(organizationId, result.ok ? CHANGES[kind] : "changed");
  },
);
