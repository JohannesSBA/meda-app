import { etbToSantim } from "@/lib/events/new-event";
import { DEAL_PERIODS, isCalendarDay, normalizeEmail, STAFF_ROLES, type DealPeriod, type StaffAccess } from "@/lib/organizations/rules";

export const PARTNER_LIMITS = { nameMax: 80, amountMaxEtb: 1_000_000, notesMax: 1000, emailMax: 254 } as const;

export const DEAL_FIELDS = ["name", "amountEtb", "period", "paidUntil", "notes"] as const;
export type DealField = (typeof DEAL_FIELDS)[number];
export type PartnerField = DealField | "email";

/** What is wrong with a field. The words are in lib/admin-partners-copy.ts. */
export type PartnerFieldError = "required" | "too-long" | "amount" | "period" | "date" | "email" | "email-used" | "email-invited";
export type PartnerErrors = Partial<Record<PartnerField, PartnerFieldError>>;
/** Why the whole form was refused. */
export type PartnerFormError = "fields" | "changed" | "no-partner" | "feature-disabled" | "has-owner";

/** What the partner forms show after a refused submit, with what was typed. */
export type PartnerFormState = { formError: PartnerFormError; errors: PartnerErrors; values: Partial<Record<PartnerField, string>> } | null;

export type DealInput = {
  name: string;
  dealAmountSantim: number;
  dealPeriod: DealPeriod;
  paidUntil: string | null;
  notes: string | null;
};

/** A saved deal as the form shows it. */
export function dealValues(deal: DealInput): Record<DealField, string> {
  return {
    name: deal.name,
    amountEtb: String(deal.dealAmountSantim / 100),
    period: deal.dealPeriod,
    paidUntil: deal.paidUntil ?? "",
    notes: deal.notes ?? "",
  };
}

type Parsed<T> = { ok: true; input: T } | { ok: false; errors: PartnerErrors };

// Loose on purpose: the invite only works for whoever receives it. This catches a missing @.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function partnerValues(formData: FormData): Partial<Record<PartnerField, string>> {
  const values: Partial<Record<PartnerField, string>> = {};
  for (const field of [...DEAL_FIELDS, "email"] as const) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value;
  }
  return values;
}

export function parseEmailField(formData: FormData): Parsed<string> {
  const email = normalizeEmail(partnerValues(formData).email ?? "");
  if (!email) return { ok: false, errors: { email: "required" } };
  if (email.length > PARTNER_LIMITS.emailMax || !EMAIL_SHAPE.test(email)) return { ok: false, errors: { email: "email" } };
  return { ok: true, input: email };
}

/** The role an owner picked for someone (MED-64), or null when they picked none. The reports are a choice for managers only. */
export function parseStaffAccess(formData: FormData): StaffAccess | null {
  const role = STAFF_ROLES.find((known) => known === formData.get("role"));
  return role ? { role, seesReports: role === "manager" && formData.get("seesReports") === "yes" } : null;
}

export function parseDeal(formData: FormData): Parsed<DealInput> {
  const values = partnerValues(formData);
  const name = (values.name ?? "").trim();
  const amount = etbToSantim((values.amountEtb ?? "").replace(/[\s,]/g, ""));
  const period = DEAL_PERIODS.find((known) => known === values.period);
  const paidUntil = (values.paidUntil ?? "").trim();
  const notes = (values.notes ?? "").trim();

  const errors: PartnerErrors = {};
  if (!name) errors.name = "required";
  else if (name.length > PARTNER_LIMITS.nameMax) errors.name = "too-long";
  if (amount === null || amount === 0 || amount > PARTNER_LIMITS.amountMaxEtb * 100) errors.amountEtb = "amount";
  if (!period) errors.period = "period";
  if (paidUntil && !isCalendarDay(paidUntil)) errors.paidUntil = "date";
  if (notes.length > PARTNER_LIMITS.notesMax) errors.notes = "too-long";
  if (Object.keys(errors).length > 0 || amount === null || !period) return { ok: false, errors };
  return { ok: true, input: { name, dealAmountSantim: amount, dealPeriod: period, paidUntil: paidUntil || null, notes: notes || null } };
}

export function parseNewPartner(formData: FormData): Parsed<DealInput & { email: string }> {
  const deal = parseDeal(formData);
  const email = parseEmailField(formData);
  if (deal.ok && email.ok) return { ok: true, input: { ...deal.input, email: email.input } };
  return { ok: false, errors: { ...(deal.ok ? {} : deal.errors), ...(email.ok ? {} : email.errors) } };
}
