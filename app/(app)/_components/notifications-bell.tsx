import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { BellIcon } from "@/app/(app)/_components/icons";
import { getSignedInUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { reportError } from "@/lib/errors";
import { NOTIFICATIONS_COPY as copy } from "@/lib/notifications-copy";
import { countUnread } from "@/lib/notifications/queries";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

/** The bell link, with a count when something is unread. Also the fallback while the count loads. */
export function BellLink({ unread = 0 }: { unread?: number }) {
  return (
    <Link
      href={SIGNED_IN_ROUTES.notifications}
      aria-label={copy.bellLabel(unread)}
      className="relative grid size-11 place-items-center rounded-full text-ink transition-colors hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <BellIcon />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-1 right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-clay px-1 text-xs font-semibold text-on-clay tabular-nums ring-2 ring-paper"
        >
          {copy.bellCount(unread)}
        </span>
      ) : null}
    </Link>
  );
}

/**
 * Reads the session and the unread count, so render it inside <Suspense>. Any failure is
 * reported and the plain bell shows instead, so the header (and every signed-in page under the
 * layout) never breaks over a badge.
 */
export async function NotificationsBell() {
  let unread = 0;
  let userId: string | undefined;
  try {
    const user = await getSignedInUser();
    userId = user?.id;
    if (user) unread = await countUnread(getDb(), user.id);
  } catch (error) {
    // Next stops prerendering at the session read by throwing; that isn't a failure, so pass it on.
    unstable_rethrow(error);
    await reportError(error, { operation: "notifications.count_unread", userId });
    // The lookup failed, so we can't tell who this is: show the plain bell rather than nothing.
    return <BellLink />;
  }
  // Public screens (event browsing) use this header too; signed-out visitors have no notifications.
  if (!userId) return null;
  return <BellLink unread={unread} />;
}
