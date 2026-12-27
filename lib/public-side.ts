import "server-only";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/feature-flags/service";

/**
 * Meda's public side: browsing, public event and host pages, open sign-up and events by regular
 * accounts. It is off while partners test Meda (MED-59), behind the `public_marketplace` flag.
 * One event's own page is decided by `loadCanOpenEvent` instead, because guests who booked keep it.
 */

/** Whether the public side is on for everyone. Waits for a real request, so a build never decides it. */
export const isPublicSideOpen = cache(async (): Promise<boolean> => {
  await connection();
  return featureEnabled("public_marketplace");
});

/** Whether this visitor gets the public side. Admins always do, so they can check it before turning it on. */
export const canUsePublicSide = cache(async (): Promise<boolean> => {
  if (await isPublicSideOpen()) return true;
  return isAdmin((await getSignedInUser())?.id);
});

/** For pages that belong to the public side: "not found" for whoever doesn't get it. */
export async function requirePublicSide(): Promise<void> {
  if (!(await canUsePublicSide())) notFound();
}

/** The same answer for the public side's API routes, or null when the visitor may go on. */
export async function refuseOutsidePublicSide(): Promise<Response | null> {
  if (await canUsePublicSide()) return null;
  return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
}
