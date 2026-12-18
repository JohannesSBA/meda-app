import Link from "next/link";
import { redirect } from "next/navigation";
import { joinGroupAction } from "@/app/(app)/join/[code]/actions";
import { JoinForm } from "@/app/(app)/join/[code]/_components/join-form";
import { actionClassName } from "@/components/ui/action-styles";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { loadInvite } from "@/lib/groups/service";
import { groupPath } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";

/** What an invite link shows: the group and a button to join it, or why the link doesn't work. */
export async function InviteView({ params }: { params: PageProps<"/join/[code]">["params"] }) {
  const copy = GROUPS_COPY[await getLocale()];
  const [{ code }, user] = await Promise.all([params, getSignedInUser()]);
  // proxy.ts sends signed-out visitors to sign in first, and brings them back here afterwards.
  if (!user) redirect(SIGN_IN_PATH);

  const invite = await loadInvite({ code, userId: user.id });
  if (!invite) {
    return (
      <div className="grid max-w-prose gap-2">
        <h1 className="font-title text-4xl md:text-5xl">{copy.join.invalidTitle}</h1>
        <p className="text-lg text-muted">{copy.join.invalidBody}</p>
      </div>
    );
  }

  const { group, memberCount, isMember } = invite;
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-base font-medium text-muted">{copy.kinds[group.kind].label}</p>
        <h1 className="font-title text-4xl break-words md:text-5xl">{copy.join.title(group.name)}</h1>
        <p className="text-lg text-muted">
          {[group.area ? copy.detail.playsIn(group.area) : null, copy.members(memberCount)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {isMember ? (
        <div className="grid gap-3">
          <p className="text-lg">{copy.join.already}</p>
          <Link href={groupPath(group.id)} className={actionClassName("primary", "justify-self-start")}>
            {copy.join.open}
          </Link>
        </div>
      ) : (
        <JoinForm action={joinGroupAction.bind(null, code)} />
      )}
    </div>
  );
}
