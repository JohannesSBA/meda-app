import Link from "next/link";
import { BellIcon } from "@/app/(signed-in)/_components/icons";
import { getSignedInUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { reportError } from "@/lib/errors";
import { NOTIFICATIONS_COPY as copy } from "@/lib/notifications-copy";
import { countUnread } from "@/lib/notifications";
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
 * Reads the unread count, so render it inside <Suspense>. A failed count is reported and the
 * plain bell shows instead, so the header never breaks over a badge.
 */
export async function NotificationsBell() {
  const user = await getSignedInUser();
  if (!user) return <BellLink />;
  let unread = 0;
  try {
    unread = await countUnread(getDb(), user.id);
  } catch (error) {
    await reportError(error, { operation: "notifications.count_unread", userId: user.id });
  }
  return <BellLink unread={unread} />;
}
