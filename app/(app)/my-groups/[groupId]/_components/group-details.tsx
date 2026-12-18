import { notFound, redirect } from "next/navigation";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { GROUPS_COPY as copy } from "@/lib/groups-copy";
import { getGroupForMember } from "@/lib/groups/queries";

/** The group query, with any database failure reported along with the group and who asked. */
const findGroup = withErrorReporting(
  (_db: Parameters<typeof getGroupForMember>[0], { groupId, userId }: Parameters<typeof getGroupForMember>[1]) => ({
    operation: "groups.details",
    userId,
    details: { groupId },
  }),
  getGroupForMember,
);

/** One group, for its members only: anyone else gets a 404, so ids don't reveal that a group exists. */
export async function GroupDetails({ params }: { params: PageProps<"/my-groups/[groupId]">["params"] }) {
  const [{ groupId }, user] = await Promise.all([params, getSignedInUser()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  const group = await findGroup(getDb(), { groupId, userId: user.id });
  if (!group) notFound();

  return (
    <article className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-base font-medium text-muted">{copy.kinds[group.kind].label}</p>
        <h1 className="font-title text-4xl break-words md:text-5xl">{group.name}</h1>
      </div>
      <ul className="grid gap-x-8 gap-y-3 border-y border-rule py-5 text-lg sm:grid-cols-3">
        {group.area ? <li>{copy.detail.playsIn(group.area)}</li> : null}
        <li>{copy.members(group.memberCount)}</li>
        <li className="font-medium">{copy.roles[group.role]}</li>
      </ul>
      <p className="max-w-prose text-base text-muted">{copy.detail.comingSoon}</p>
    </article>
  );
}
