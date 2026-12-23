import "server-only";
import { getDb } from "@/lib/db/client";
import { pickNextUp } from "@/lib/dashboard/rules";
import { withErrorReporting } from "@/lib/errors";
import { listMyEvents } from "@/lib/events/queries";
import type { MyEvent } from "@/lib/events/rules";
import { listMyGroups, type MyGroup } from "@/lib/groups/queries";
import { getHostCard, type HostCard } from "@/lib/hosts/card-queries";
import { countEventsAttended } from "@/lib/people/queries";

export type ProfileOverview = {
  /** Their record as a host, or null before Meda has stored their name. */
  host: HostCard | null;
  eventsAttended: number;
  nextUp: MyEvent[];
  /** The first page of their groups, by name. */
  groups: MyGroup[];
};

/** What `/profile` shows a person about themselves, beyond their account details. */
export const loadProfileOverview = withErrorReporting(
  ({ userId }: { userId: string; now: Date }) => ({ operation: "profile.overview", userId }),
  async ({ userId, now }: { userId: string; now: Date }): Promise<ProfileOverview> => {
    const db = getDb();
    const [host, eventsAttended, mine, groups] = await Promise.all([
      getHostCard(db, userId, now),
      countEventsAttended(db, userId),
      listMyEvents(db, { userId, page: 1, now, upcomingOnly: true }),
      listMyGroups(db, { userId, page: 1 }),
    ]);
    return { host, eventsAttended, nextUp: pickNextUp(mine.items), groups: groups.items };
  },
);
