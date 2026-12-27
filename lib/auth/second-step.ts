import "server-only";
import { and, eq, ne, or } from "drizzle-orm";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { callAuth, type AuthCall } from "@/lib/auth/call";
import type { SecondStepCode } from "@/lib/auth/second-step-codes";
import { getAuth, getSignedInSession } from "@/lib/auth/server";
import type { SessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { organizationMembers, sessions, users } from "@/lib/db/schema";
import { checkLimit } from "@/lib/limits/service";
import { recordRefusal } from "@/lib/security-log/service";

/**
 * The second step when signing in (MED-44): a code from an authenticator app after the password.
 * Better Auth's two-factor plugin keeps the secrets and checks the codes (lib/auth/create-auth.ts).
 */

/** Admins must have it (lib/admin/access.ts refuses them without). A partner's owner is asked and can skip. */
export type SecondStep = { isOn: boolean; use: "required" | "offered" | "not-offered" };

export async function loadSecondStep(userId: string): Promise<SecondStep> {
  const [person] = await getDb()
    .select({ isOn: users.twoFactorEnabled, role: users.role, member: organizationMembers.role })
    .from(users)
    .leftJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .where(eq(users.id, userId));
  const use = person?.role === "admin" ? "required" : person?.member === "owner" ? "offered" : "not-offered";
  return { isOn: person?.isOn ?? false, use };
}

/** What an app needs to start making codes, and the backup codes. Shown once, never stored readable. */
export type NewSecondStep = { appLink: string; key: string; qrSvg: string; backupCodes: string[] };

/** Checks the password and makes a new secret. Nothing changes for signing in until `confirmSecondStep`. */
export async function startSecondStep(user: SessionUser, password: string): Promise<AuthCall<NewSecondStep>> {
  const limit = await checkLimit("confirmPassword", { email: user.email });
  if (!limit.ok) return limit;
  const started = await callAuth(getAuth().api.enableTwoFactor({ body: { password, method: "totp" }, headers: await headers() }));
  if (!started.ok) return started;
  if (started.data.method !== "totp") throw new Error("Expected a secret for an authenticator app");
  const { totpURI: appLink, backupCodes } = started.data;
  const key = new URL(appLink).searchParams.get("secret") ?? "";
  return { ok: true, data: { appLink, key, backupCodes, qrSvg: await QRCode.toString(appLink, { type: "svg", errorCorrectionLevel: "M", margin: 2 }) } };
}

/** Turns the second step on once a code from the app is right, and ends every sign-in that never passed it. */
export async function confirmSecondStep(user: SessionUser, code: string): Promise<AuthCall> {
  const limit = await checkLimit("setUpSecondStep", { account: user.id });
  if (!limit.ok) return limit;
  const confirmed = await callAuth(getAuth().api.verifyTOTP({ body: { code }, headers: await headers() }));
  if (!confirmed.ok) return confirmed;
  // Turning it on gives this browser a new session; Better Auth's answer still names the old one.
  const current = await getSignedInSession();
  const others = and(eq(sessions.userId, user.id), current ? ne(sessions.id, current.id) : undefined);
  // An admin's views of other people started from sign-ins that never passed it either.
  await getDb().delete(sessions).where(or(others, eq(sessions.impersonatedBy, user.id)));
  return confirmed;
}

export async function turnOffSecondStep(user: SessionUser, password: string): Promise<AuthCall> {
  const limit = await checkLimit("confirmPassword", { email: user.email });
  if (!limit.ok) return limit;
  return callAuth(getAuth().api.disableTwoFactor({ body: { password }, headers: await headers() }));
}

/** New backup codes; the old ones stop working. */
export async function renewBackupCodes(user: SessionUser, password: string): Promise<AuthCall<string[]>> {
  const limit = await checkLimit("confirmPassword", { email: user.email });
  if (!limit.ok) return limit;
  const renewed = await callAuth(getAuth().api.generateBackupCodes({ body: { password }, headers: await headers() }));
  return renewed.ok ? { ok: true, data: renewed.data.backupCodes } : renewed;
}

/** Finishes a sign-in whose password was right, with a code from the app or a backup code. */
export async function passSecondStep(code: SecondStepCode) {
  const limit = await checkLimit("secondStep", {});
  if (!limit.ok) return limit;
  const request = { body: { code: code.value }, headers: await headers() };
  const passed = await (code.kind === "app" ? callAuth(getAuth().api.verifyTOTP(request)) : callAuth(getAuth().api.verifyBackupCode(request)));
  // Better Auth's own limit for an account, which doesn't say whose it is.
  if (!passed.ok && passed.code === "ACCOUNT_TEMPORARILY_LOCKED") recordRefusal("secondStep");
  return passed;
}
