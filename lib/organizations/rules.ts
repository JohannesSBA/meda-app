import { addisAbabaToUtc } from "@/lib/time";

/**
 * Partner rules (MED-17): the deal, whether it is paid up, and who may accept an invite. Pure, so
 * the schema, screens and services all use the same ones.
 */

export const ORGANIZATION_ROLES = ["owner", "manager", "receptionist", "accountant"] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

/** The roles an owner gives out (MED-64). Meda's admins invite the owner. */
export const STAFF_ROLES = ["manager", "receptionist", "accountant"] as const satisfies readonly OrganizationRole[];
export type StaffRole = (typeof STAFF_ROLES)[number];

/** What someone may do in their partner: their role, and for a manager whether the owner lets them see the reports. */
export type Access = { role: OrganizationRole; seesReports: boolean };
export type StaffAccess = { role: StaffRole; seesReports: boolean };

/**
 * - `runEvents`: add, change and cancel events, and message their guests.
 * - `takeBookings`: see the calendar, bookings and guests, book for a caller, record what guests pay, check people in.
 * - `recordMoney`: write down expenses and other income.
 * - `seeReports`: every total: the reports, their downloads, and what an event brought in.
 * - `manageVenue`: the team, the pitches, the deal and getting paid.
 */
export type Permission = "runEvents" | "takeBookings" | "recordMoney" | "seeReports" | "manageVenue";

const ALLOWED: Record<Permission, readonly OrganizationRole[]> = {
  runEvents: ["owner", "manager"],
  takeBookings: ["owner", "manager", "receptionist"],
  recordMoney: ["owner", "manager", "accountant"],
  seeReports: ["owner", "accountant"],
  manageVenue: ["owner"],
};

/** The one rule for what a member of a partner may do (MED-64). Screens and changes both ask it. */
export function may({ role, seesReports }: Access, permission: Permission): boolean {
  if (permission === "seeReports" && role === "manager") return seesReports;
  return ALLOWED[permission].includes(role);
}

/** How often a partner pays. */
export const DEAL_PERIODS = ["month", "year"] as const;
export type DealPeriod = (typeof DEAL_PERIODS)[number];

/** How long an invite link works. Sending it again starts the count over. */
export const INVITE_DAYS = 14;

/** The most people a partner can have, counting invites not accepted yet. */
export const TEAM_MAX = 20;

export type DealState = "unpaid" | "overdue" | "paid";

/** Whether the deal is paid up on `today` ("YYYY-MM-DD"). The paid-until day itself is still covered. */
export function dealState(paidUntil: string | null, today: string): DealState {
  if (paidUntil === null) return "unpaid";
  // ISO days sort as text.
  return paidUntil < today ? "overdue" : "paid";
}

/** True for a day that exists, written "YYYY-MM-DD". */
export function isCalendarDay(value: string): boolean {
  return addisAbabaToUtc(value, "12:00") !== null;
}

/**
 * The paid-until day after one more payment. A late payment covers the period that was owed, so
 * it counts on from the old date; a first payment counts from today. Jan 31 plus a month is the
 * last day of February.
 */
export function nextPaidUntil(paidUntil: string | null, period: DealPeriod, today: string): string {
  const from = paidUntil ?? today;
  if (!isCalendarDay(from)) throw new RangeError(`Expected a day like 2026-12-22, got ${from}`);
  const [year, month, day] = from.split("-").map(Number);
  const months = period === "year" ? 12 : 1;
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export type InviteUser = { email: string; emailVerified?: boolean; createdAt: string | Date };
export type InviteDecision = "ready" | "sign-up" | "expired" | "wrong-email" | "unverified" | "existing-account";

/**
 * What someone opening an invite can do. Partner accounts are made for the partner, so an account
 * that existed before the invite can't become one.
 */
export function decideInvite(
  { invite, user, now }: { invite: { email: string; createdAt: Date; expiresAt: Date }; user: InviteUser | null; now: Date },
): InviteDecision {
  if (invite.expiresAt.getTime() <= now.getTime()) return "expired";
  if (!user) return "sign-up";
  if (normalizeEmail(user.email) !== invite.email) return "wrong-email";
  if (user.emailVerified !== true) return "unverified";
  if (new Date(user.createdAt).getTime() < invite.createdAt.getTime()) return "existing-account";
  return "ready";
}
