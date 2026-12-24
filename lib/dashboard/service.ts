import "server-only";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { listHappeningSoon, listMyEvents, type OpenEvent } from "@/lib/events/queries";
import type { MyEvent } from "@/lib/events/rules";
import { listMyGroups, type MyGroup } from "@/lib/groups/queries";
import { GROUP_SHORTCUT_LIMIT, HAPPENING_SOON_LIMIT, pickNextUp } from "@/lib/dashboard/rules";

export type DashboardView = {
  nextUp: MyEvent[];
  /** Null when the person can't browse, because the public side is off (MED-59). */
  soon: OpenEvent[] | null;
  groups: MyGroup[];
  /** True when the person is in more groups than `groups` lists. */
  moreGroups: boolean;
};

/**
 * Everything the dashboard shows for `userId` at `now`, read in parallel. "Next up" comes from the
 * first page of the person's upcoming, not-cancelled events, soonest first.
 */
export const loadDashboard = withErrorReporting(
  ({ userId }: { userId: string; now: Date; canBrowse: boolean }) => ({ operation: "dashboard.load", userId }),
  async ({ userId, now, canBrowse }: { userId: string; now: Date; canBrowse: boolean }): Promise<DashboardView> => {
    const db = getDb();
    const [mine, soon, groups] = await Promise.all([
      listMyEvents(db, { userId, page: 1, now, upcomingOnly: true }),
      canBrowse ? listHappeningSoon(db, { userId, now, limit: HAPPENING_SOON_LIMIT }) : null,
      listMyGroups(db, { userId, page: 1 }),
    ]);
    return {
      nextUp: pickNextUp(mine.items),
      soon,
      groups: groups.items.slice(0, GROUP_SHORTCUT_LIMIT),
      moreGroups: groups.items.length > GROUP_SHORTCUT_LIMIT || groups.hasNextPage,
    };
  },
);
