import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { makeCoverAction, removePictureAction, uploadPictureAction } from "@/app/(app)/_actions/pictures";
import { EventLine } from "@/app/(app)/_components/event-line";
import { GalleryEditor } from "@/app/(app)/_components/gallery-editor";
import { GalleryView } from "@/app/(app)/_components/gallery-view";
import { UserAvatar } from "@/app/(app)/_components/user-avatar";
import { VerifiedBadge } from "@/app/(app)/_components/verified-badge";
import {
  deleteGroupAction,
  editGroupAction,
  leaveGroupAction,
  promoteMemberAction,
  removeMemberAction,
  resetInviteAction,
} from "@/app/(app)/my-groups/[groupId]/actions";
import { EditGroupFields } from "@/app/(app)/my-groups/[groupId]/_components/edit-group-fields";
import { CopyLink } from "@/components/ui/copy-link";
import { NoticeForm } from "@/app/(app)/my-groups/[groupId]/_components/notice-form";
import { ActionDock } from "@/components/ui/action-dock";
import { ListRow } from "@/components/ui/list-row";
import { MenuSection } from "@/components/ui/menu-section";
import { SectionHeading } from "@/components/ui/section-heading";
import { actionClassName } from "@/components/ui/action-styles";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { spotsLeft } from "@/lib/events/rules";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { loadGroupPage } from "@/lib/groups/service";
import { canUsePublicSide } from "@/lib/public-side";
import { eventPath, newGroupGamePath } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import { PICTURES_COPY } from "@/lib/pictures-copy";
import type { PictureOwner } from "@/lib/pictures/rules";
import { loadCovers, loadPictures, picturesEnabled } from "@/lib/pictures/service";

/** One group, for its members only: anyone else gets a 404, so ids don't reveal that a group exists. */
export async function GroupDetails({ params }: { params: PageProps<"/my-groups/[groupId]">["params"] }) {
  const [{ groupId }, user, locale] = await Promise.all([params, getSignedInUser(), getLocale()]);
  const copy = GROUPS_COPY[locale];
  const detail = copy.detail;
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  // Which games are still to come depends on the current time: read it per request.
  await io();
  const view = await loadGroupPage({ groupId, userId: user.id, now: new Date() });
  if (!view) notFound();
  const { group, members, games, inviteUrl } = view;
  const isOrganizer = group.role === "organizer";
  const organizers = members.filter((member) => member.role === "organizer").length;
  const owner: PictureOwner = { kind: "group", id: group.id };
  const [pictures, covers, canHost] = await Promise.all([loadPictures(owner), loadCovers({ kind: "event", ids: games.map(({ event }) => event.id) }), canUsePublicSide()]);
  const picturesCopy = PICTURES_COPY[locale];

  const facts = [copy.kinds[group.kind].label, group.area, copy.members(group.memberCount), isOrganizer ? copy.organizing : null];

  return (
    <article className="grid gap-8">
      <div className="grid gap-4">
        <GalleryView pictures={pictures} title={group.name} copy={picturesCopy} />
        <div className="grid gap-1">
          <h1 className="font-title text-4xl break-words md:text-5xl">
            {group.name} {group.verifiedAt ? <VerifiedBadge {...copy.verified} /> : null}
          </h1>
          <p className="text-lg text-muted">{facts.filter(Boolean).join(" · ")}</p>
        </div>
      </div>

      <section aria-labelledby="group-events" className="grid gap-3">
        <SectionHeading id="group-events" title={detail.games.title} />
        {canHost && games.length > 0 ? (
          <ul className="grid gap-1">
            {games.map(({ event, spotsTaken }) => (
              <EventLine
                key={event.id}
                event={event}
                cover={covers.get(event.id) ?? null}
                href={eventPath(event.id)}
                value={
                  <>
                    {detail.games.spotsLeft(spotsLeft(event.capacity, spotsTaken))}
                    {event.membersOnly ? <span className="block font-normal text-muted">{detail.games.membersOnly}</span> : null}
                  </>
                }
                locale={locale}
              />
            ))}
          </ul>
        ) : (
          <p className="max-w-prose text-base text-muted">{isOrganizer ? detail.games.emptyOrganizer : detail.games.empty}</p>
        )}
        {isOrganizer && canHost ? (
          <ActionDock>
            <Link href={newGroupGamePath(group.id)} className={actionClassName("primary")}>
              {detail.games.schedule}
            </Link>
          </ActionDock>
        ) : null}
      </section>

      <section aria-labelledby="group-members" className="grid gap-3">
        <SectionHeading id="group-members" title={detail.members.title} />
        <ul className="border-t border-rule">
          {members.map((member) => {
            const name = member.name ?? detail.members.unknownName;
            const canManage = isOrganizer && member.role === "member" && member.userId !== user.id;
            return (
              <ListRow
                key={member.userId}
                picture={<UserAvatar user={{ name, email: "" }} />}
                title={
                  <>
                    {name} {member.userId === user.id ? <span className="font-normal text-muted">{detail.members.you}</span> : null}
                  </>
                }
                value={member.role === "organizer" ? <span className="font-normal text-muted">{detail.members.roles.organizer}</span> : null}
                opens={
                  canManage ? (
                    <>
                      <NoticeForm action={promoteMemberAction.bind(null, group.id)} submit={detail.members.promote} submitLabel={detail.members.promoteLabel(name)} variant="quiet">
                        <input type="hidden" name="userId" value={member.userId} />
                      </NoticeForm>
                      <p className="pt-2 text-base text-muted">{detail.members.removeAsk}</p>
                      <NoticeForm action={removeMemberAction.bind(null, group.id)} submit={detail.members.remove} submitLabel={detail.members.removeLabel(name)} variant="quiet">
                        <input type="hidden" name="userId" value={member.userId} />
                      </NoticeForm>
                    </>
                  ) : undefined
                }
              />
            );
          })}
        </ul>
      </section>

      <div className="border-t border-rule">
        {inviteUrl ? (
          <MenuSection id="group-invite" title={detail.invite.title} state={detail.invite.state}>
            <p className="max-w-prose text-base text-muted">{detail.invite.body}</p>
            <CopyLink id="invite-link" url={inviteUrl} words={copy.detail.invite} />
            <NoticeForm action={resetInviteAction.bind(null, group.id)} submit={detail.invite.reset} variant="quiet">
              <p className="text-base text-muted">{detail.invite.resetHint}</p>
            </NoticeForm>
          </MenuSection>
        ) : null}

        {isOrganizer ? (
          <>
            <MenuSection id="group-pictures" title={picturesCopy.title} state={picturesCopy.count(pictures.length)}>
              <GalleryEditor
                pictures={pictures}
                enabled={picturesEnabled()}
                hint={picturesCopy.groupHint}
                uploadAction={uploadPictureAction.bind(null, owner)}
                removeAction={removePictureAction.bind(null, owner)}
                coverAction={makeCoverAction.bind(null, owner)}
              />
            </MenuSection>
            <MenuSection id="group-edit" title={detail.edit.title} state={detail.edit.state}>
              <NoticeForm action={editGroupAction.bind(null, group.id)} submit={detail.edit.submit} pending={detail.edit.submitting} variant="quiet" className="max-w-xl gap-5">
                <EditGroupFields name={group.name} kind={group.kind} area={group.area} locale={locale} />
              </NoticeForm>
            </MenuSection>
          </>
        ) : null}

        <MenuSection id="group-leave" title={detail.leave.title}>
          <p className="max-w-prose text-base text-muted">{group.memberCount <= 1 ? detail.leave.lastBody : detail.leave.body}</p>
          {isOrganizer && organizers <= 1 && group.memberCount > 1 ? (
            <p className="max-w-prose text-base">{detail.refusals["last-organizer"]}</p>
          ) : (
            <NoticeForm action={leaveGroupAction.bind(null, group.id)} submit={detail.leave.submit} variant="quiet" />
          )}
        </MenuSection>

        {isOrganizer ? (
          <MenuSection id="group-delete" title={detail.remove.title}>
            <p className="max-w-prose text-base text-muted">{detail.remove.body}</p>
            <NoticeForm action={deleteGroupAction.bind(null, group.id)} submit={detail.remove.submit} variant="quiet">
              <label className="flex min-h-11 items-center gap-3 text-base">
                <input type="checkbox" name="confirm" value="yes" className="size-5 shrink-0 accent-ink" />
                {detail.remove.confirm}
              </label>
            </NoticeForm>
          </MenuSection>
        ) : null}
      </div>
    </article>
  );
}
