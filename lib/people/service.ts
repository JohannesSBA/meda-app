import "server-only";
import type { SessionUser } from "@/lib/auth/session-lookup";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { rememberPerson } from "@/lib/people/queries";

/** Materialize auth-provider sign-up/session identities without copying authorization claims. */
export const synchronizeAuthProfile = withErrorReporting(
  (user: SessionUser) => ({ operation: "people.synchronize", userId: user.id }),
  async (user: SessionUser): Promise<void> => {
    await rememberPerson(getDb(), { userId: user.id, name: user.name.trim() || user.email || user.id, email: user.email, now: new Date() });
  },
);
