import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { makeCoverAction, removePictureAction, uploadPictureAction } from "@/app/(app)/_actions/pictures";
import { EventSummary } from "@/app/(app)/_components/event-summary";
import { GalleryEditor } from "@/app/(app)/_components/gallery-editor";
import { GalleryView } from "@/app/(app)/_components/gallery-view";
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-3 border-t border-rule pt-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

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

  return (
    <article className="grid gap-8">
      <div className="grid gap-4">
        <GalleryView pictures={pictures} title={group.name} copy={picturesCopy} />
        <div className="grid gap-2">
          <p className="text-base font-medium text-muted">{copy.kinds[group.kind].label}</p>
          <h1 className="font-title text-4xl break-words md:text-5xl">
            {group.name} {group.verifiedAt ? <VerifiedBadge {...copy.verified} /> : null}
          </h1>
        </div>
        <ul className="grid gap-x-8 gap-y-3 border-t border-rule pt-5 text-lg sm:grid-cols-3">
          {group.area ? <li>{detail.playsIn(group.area)}</li> : null}
          <li>{copy.members(group.memberCount)}</li>
          <li className="font-medium">{copy.roles[group.role]}</li>
        </ul>
      </div>

      <Section title={detail.games.title}>
        {canHost && games.length > 0 ? (
          <ul className="divide-y divide-rule border-y border-rule">
            {games.map(({ event, spotsTaken }) => (
              <li key={event.id}>
                <EventSummary
                  event={event}
                  cover={covers.get(event.id) ?? null}
                  href={eventPath(event.id)}
                  locale={locale}
                  note={[event.membersOnly ? detail.games.membersOnly : null, detail.games.spotsLeft(spotsLeft(event.capacity, spotsTaken))]
                    .filter(Boolean)
                    .join(" · ")}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="max-w-prose text-base text-muted">{isOrganizer ? detail.games.emptyOrganizer : detail.games.empty}</p>
        )}
        {isOrganizer && canHost ? (
          <Link href={newGroupGamePath(group.id)} className={actionClassName("primary", "justify-self-start")}>
            {detail.games.schedule}
          </Link>
        ) : null}
      </Section>

      <Section title={detail.members.title}>
        <ul className="divide-y divide-rule border-y border-rule">
          {members.map((member) => {
            const name = member.name ?? detail.members.unknownName;
            const canManage = isOrganizer && member.role === "member" && member.userId !== user.id;
            return (
              <li key={member.userId} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="text-lg font-semibold break-words">
                    {name} {member.userId === user.id ? <span className="font-normal text-muted">{detail.members.you}</span> : null}
                  </p>
                  <p className="text-base text-muted">{detail.members.roles[member.role]}</p>
                </div>
                {canManage ? (
                  <div className="flex flex-wrap gap-3">
                    <NoticeForm
                      action={promoteMemberAction.bind(null, group.id)}
                      submit={detail.members.promote}
                      submitLabel={detail.members.promoteLabel(name)}
                      variant="quiet"
                    >
                      <input type="hidden" name="userId" value={member.userId} />
                    </NoticeForm>
                    <NoticeForm
                      action={removeMemberAction.bind(null, group.id)}
                      submit={detail.members.remove}
                      submitLabel={detail.members.removeLabel(name)}
                      variant="quiet"
                    >
                      <input type="hidden" name="userId" value={member.userId} />
                    </NoticeForm>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Section>

      {inviteUrl ? (
        <Section title={detail.invite.title}>
          <p className="max-w-prose text-base text-muted">{detail.invite.body}</p>
          <CopyLink id="invite-link" url={inviteUrl} words={copy.detail.invite} />
          <NoticeForm action={resetInviteAction.bind(null, group.id)} submit={detail.invite.reset} variant="quiet">
            <p className="text-sm text-muted">{detail.invite.resetHint}</p>
          </NoticeForm>
        </Section>
      ) : null}

      {isOrganizer ? (
        <Section title={picturesCopy.title}>
          <GalleryEditor
            pictures={pictures}
            enabled={picturesEnabled()}
            hint={picturesCopy.groupHint}
            uploadAction={uploadPictureAction.bind(null, owner)}
            removeAction={removePictureAction.bind(null, owner)}
            coverAction={makeCoverAction.bind(null, owner)}
          />
        </Section>
      ) : null}

      {isOrganizer ? (
        <Section title={detail.edit.title}>
          <NoticeForm action={editGroupAction.bind(null, group.id)} submit={detail.edit.submit} pending={detail.edit.submitting} className="max-w-xl gap-5">
            <EditGroupFields name={group.name} kind={group.kind} area={group.area} locale={locale} />
          </NoticeForm>
        </Section>
      ) : null}

      <Section title={detail.leave.title}>
        <p className="max-w-prose text-base text-muted">{group.memberCount <= 1 ? detail.leave.lastBody : detail.leave.body}</p>
        {isOrganizer && organizers <= 1 && group.memberCount > 1 ? (
          <p className="max-w-prose text-base">{detail.refusals["last-organizer"]}</p>
        ) : (
          <NoticeForm action={leaveGroupAction.bind(null, group.id)} submit={detail.leave.submit} variant="quiet" />
        )}
      </Section>

      {isOrganizer ? (
        <Section title={detail.remove.title}>
          <p className="max-w-prose text-base text-muted">{detail.remove.body}</p>
          <NoticeForm action={deleteGroupAction.bind(null, group.id)} submit={detail.remove.submit}>
            <label className="flex items-start gap-3 text-base">
              <input type="checkbox" name="confirm" value="yes" className="mt-1 size-5 accent-clay" />
              {detail.remove.confirm}
            </label>
          </NoticeForm>
        </Section>
      ) : null}
    </article>
  );
}
