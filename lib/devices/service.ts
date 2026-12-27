import "server-only";
import { takeReturnPath } from "@/lib/auth/return-cookie";
import { RETURN_PARAM } from "@/lib/auth/return-path";
import { AFTER_SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { deviceLimitFor, keepWithinDeviceLimit, listDevices, signOutDevices, signOutStaffMember, type SignedInDevice } from "@/lib/devices/queries";

/** Tells someone who just signed in which device Meda signed out to make room. */
export const DEVICE_LIMIT_PATH = "/auth/device-limit";
/** The query parameter with the devices signed out, as device codes (lib/devices/names.ts). */
export const SIGNED_OUT_PARAM = "out";

/**
 * Finishes a sign-in: keeps the account within its number of devices (MED-43) and answers the page
 * to go to. Call it wherever a password or code starts the session with this `token`.
 */
export async function finishSignIn(token: string | null | undefined): Promise<string> {
  const signedOut = token ? await keepWithinDeviceLimit(getDb(), { token, now: new Date() }) : [];
  const next = await takeReturnPath(AFTER_SIGN_IN_PATH);
  if (signedOut.length === 0) return next;
  return `${DEVICE_LIMIT_PATH}?${new URLSearchParams([...signedOut.map(({ device }) => [SIGNED_OUT_PARAM, device ?? "unknown"]), [RETURN_PARAM, next]])}`;
}

/** The devices a person is signed in on, and how many they can be. */
export async function loadDevices(userId: string): Promise<{ devices: SignedInDevice[]; limit: number }> {
  const [devices, limit] = await Promise.all([listDevices(getDb(), { userId, now: new Date() }), deviceLimitFor(getDb(), userId)]);
  return { devices, limit };
}

export async function loadDeviceLimit(userId: string): Promise<number> {
  return deviceLimitFor(getDb(), userId);
}

export async function endDevices(which: { userId: string; currentId: string; deviceId?: string }): Promise<void> {
  await signOutDevices(getDb(), { ...which, now: new Date() });
}

export async function endStaffDevices(who: { ownerId: string; userId: string }): ReturnType<typeof signOutStaffMember> {
  return signOutStaffMember(getDb(), { ...who, now: new Date() });
}
