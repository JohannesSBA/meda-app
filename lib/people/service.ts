import "server-only";
import type { SessionUser } from "@/lib/auth/session-lookup";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { loadHostCard } from "@/lib/events/service";
import type { HostCard } from "@/lib/hosts/card-queries";
import { rememberPerson } from "@/lib/people/queries";

/** Materialize auth-provider sign-up/session identities without copying authorization claims. */
export const synchronizeAuthProfile = withErrorReporting(
  (user: SessionUser) => ({ operation: "people.synchronize", userId: user.id }),
  async (user: SessionUser): Promise<void> => {
    await rememberPerson(getDb(), { userId: user.id, name: user.name.trim() || user.email || user.id, email: user.email, now: new Date() });
  },
);

/** A person's public profile, or null when they have none: only people who host an event anyone can find do. Shared by the page and its metadata. */
export async function loadPublicProfile(userId: string): Promise<HostCard | null> {
  const person = await loadHostCard(userId);
  return person?.hasPublicProfile ? person : null;
}
