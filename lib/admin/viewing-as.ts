import "server-only";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { getSignedInSession } from "@/lib/auth/server";
import { getLocale } from "@/lib/i18n/server";

/**
 * While a Meda admin views Meda as someone (issue #80, part 2), they can look but change nothing:
 * whatever they did would look like the person did it. Every action a signed-in person can run
 * calls this first and returns its message as its error when it isn't null
 * (tests/repo.tests/viewing-as-actions.test.ts lists the few that don't). Checked on the server, so a crafted
 * request is refused too.
 */
export async function blockedWhileViewingAs(): Promise<string | null> {
  const session = await getSignedInSession();
  if (!session?.impersonatedBy) return null;
  return ADMIN_COPY[await getLocale()].viewing.blocked;
}
