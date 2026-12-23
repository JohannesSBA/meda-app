import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventCard } from "@/app/(app)/_components/event-card";
import { EVENT_GRIDS } from "@/app/(app)/_components/event-grid-styles";
import { PersonRecord } from "@/app/(app)/_components/person-record";
import { VerifiedBadge } from "@/app/(app)/_components/verified-badge";
import { removeProfilePictureAction, uploadProfilePictureAction } from "@/app/(app)/profile/actions";
import { PictureForm } from "@/app/(app)/profile/_components/picture-form";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { nextUpHref } from "@/lib/dashboard/rules";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { toEventCard } from "@/lib/events/cards";
import { formatMonthYear } from "@/lib/format";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { getLocale } from "@/lib/i18n/server";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import { loadCovers } from "@/lib/pictures/service";
import { PROFILE_COPY } from "@/lib/profile-copy";
import { loadProfileOverview } from "@/lib/profile/overview";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH, groupPath, personPath, SIGNED_IN_ROUTES } from "@/lib/routes";

const LINK = `${TEXT_LINK} justify-self-start text-base`;

/** The signed-in person's own profile: who they are, their record, what they're going to and their groups, with the picture controls. */
export async function ProfileDetails() {
  const locale = await getLocale();
  const copy = PROFILE_COPY[locale];
  const words = EVENT_PAGE_COPY[locale].hostCard;
  const user = await getSignedInUser();
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  // What's coming up depends on the current time: read it per request, never in a prerender.
  await io();
  const { host, eventsAttended, nextUp, groups } = await loadProfileOverview({ userId: user.id, now: new Date() });
  const canBrowse = await canUsePublicSide();
  const covers = await loadCovers({ kind: "event", ids: nextUp.map(({ event }) => event.id) });

  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-8">
      <PersonRecord
        name={user.name}
        email={user.email}
        image={user.image ?? null}
        locale={locale}
        counts={[
          { label: copy.eventsAttended, count: eventsAttended },
          { label: words.eventsHosted, count: host?.eventsHosted ?? 0 },
          { label: words.guestsCheckedIn, count: host?.guestsCheckedIn ?? 0 },
        ]}
      >
        <dl className="grid gap-1 text-base">
          <div>
            <dt className="sr-only">{copy.email}</dt>
            <dd className="break-all">{user.email}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted">{copy.joined}</dt>
            <dd>{formatMonthYear(new Date(user.createdAt).toISOString(), locale)}</dd>
          </div>
        </dl>
      </PersonRecord>

      <div className="grid content-start gap-12 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <section aria-labelledby="next-title" className="grid gap-5">
          <h2 id="next-title" className="text-2xl font-semibold">
            {copy.nextUp.title}
          </h2>
          {nextUp.length > 0 ? (
            <>
              <ul className={EVENT_GRIDS.beside}>
                {nextUp.map((item) => (
                  <li key={item.event.id}>
                    <EventCard
                      event={toEventCard(item.event, covers.get(item.event.id) ?? null)}
                      href={nextUpHref(item)}
                      note={MY_EVENTS_COPY[locale].role(item.role)}
                      locale={locale}
                      titleAs="h3"
                    />
                  </li>
                ))}
              </ul>
              <Link href={SIGNED_IN_ROUTES.myEvents} className={LINK}>
                {copy.nextUp.seeAll}
              </Link>
            </>
          ) : (
            <div className="grid max-w-prose gap-4 border-t border-rule pt-5">
              <p className="text-lg">{copy.nextUp.empty}</p>
              {canBrowse ? (
                <div className="flex flex-wrap gap-3">
                  <Link href={EVENT_SEARCH_PATH} className={actionClassName("primary")}>
                    {MY_EVENTS_COPY[locale].empty.browse}
                  </Link>
                  <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName("quiet")}>
                    {MY_EVENTS_COPY[locale].empty.host}
                  </Link>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <section aria-labelledby="groups-title" className="grid gap-5">
          <h2 id="groups-title" className="text-2xl font-semibold">
            {copy.groups.title}
          </h2>
          {groups.length > 0 ? (
            <ul className="divide-y divide-rule border-y border-rule">
              {groups.map((group) => (
                <li key={group.id}>
                  <Link
                    href={groupPath(group.id)}
                    className="flex min-h-14 flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-4 transition-colors hover:bg-ink/4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <span className="min-w-0 text-lg font-semibold break-words">
                      {group.name} {group.verifiedAt ? <VerifiedBadge variant="inline" {...GROUPS_COPY[locale].verified} /> : null}
                    </span>
                    <span className="text-base text-muted">
                      {GROUPS_COPY[locale].kinds[group.kind].label} · {GROUPS_COPY[locale].members(group.memberCount)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-rule pt-5 text-lg">{copy.groups.empty}</p>
          )}
          <Link href={SIGNED_IN_ROUTES.myGroups} className={LINK}>
            {groups.length > 0 ? copy.groups.seeAll : copy.groups.start}
          </Link>
        </section>
      </div>

      {/* After the events on a phone; under the name on wide screens. */}
      <div className="grid content-start gap-8 lg:col-start-1 lg:row-start-2">
        <section aria-labelledby="picture-title" className="grid gap-3 border-t border-rule pt-6">
          <h2 id="picture-title" className="text-xl font-semibold">
            {copy.picture.title}
          </h2>
          <p className="text-base text-muted">{copy.picture.hint}</p>
          <PictureForm hasPicture={Boolean(user.image)} uploadAction={uploadProfilePictureAction} removeAction={removeProfilePictureAction} />
        </section>

        <section aria-labelledby="public-title" className="grid gap-3 border-t border-rule pt-6">
          <h2 id="public-title" className="text-xl font-semibold">
            {copy.publicProfile.title}
          </h2>
          <p className="text-base text-muted">{canBrowse && host?.hasPublicProfile ? copy.publicProfile.shown : copy.publicProfile.none}</p>
          {canBrowse && host?.hasPublicProfile ? (
            <Link href={personPath(user.id)} className={LINK}>
              {copy.publicProfile.see}
            </Link>
          ) : null}
          <Link href={SIGNED_IN_ROUTES.settings} className={LINK}>
            {copy.editDetails}
          </Link>
        </section>
      </div>
    </div>
  );
}
