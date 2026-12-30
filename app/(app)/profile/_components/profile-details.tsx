import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventLine } from "@/app/(app)/_components/event-line";
import { GroupLine } from "@/app/(app)/_components/group-line";
import { TicketIcon } from "@/app/(app)/_components/icons";
import { MyPart } from "@/app/(app)/_components/my-part";
import { PersonRecord } from "@/app/(app)/_components/person-record";
import { SignOutForm } from "@/app/(app)/_components/sign-out-form";
import { EditPicture } from "@/app/(app)/profile/_components/edit-picture";
import { actionClassName } from "@/components/ui/action-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { ListRow } from "@/components/ui/list-row";
import { SectionHeading } from "@/components/ui/section-heading";
import { isAdminAccount } from "@/lib/admin/access";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { nextUpHref } from "@/lib/dashboard/rules";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { formatMonthYear } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import { loadCovers } from "@/lib/pictures/service";
import { PROFILE_COPY } from "@/lib/profile-copy";
import { loadProfileOverview } from "@/lib/profile/overview";
import { canUsePublicSide } from "@/lib/public-side";
import { ADMIN_ROUTES, EVENT_SEARCH_PATH, personPath, SIGNED_IN_ROUTES } from "@/lib/routes";

/** How many groups show before the link to all of them. */
const GROUPS_SHOWN = 4;

/** The signed-in person's own profile: what they've done, what they're going to and their groups. Their account details are in Settings. */
export async function ProfileDetails() {
  const [user, locale] = await Promise.all([getSignedInUser(), getLocale()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);
  const copy = PROFILE_COPY[locale];
  const words = EVENT_PAGE_COPY[locale].hostCard;
  const menu = DASHBOARD_COPY[locale].menu;

  // What's coming up depends on the current time: read it per request, never in a prerender.
  await io();
  const [{ host, eventsAttended, nextUp, groups }, canBrowse, isAdmin] = await Promise.all([
    loadProfileOverview({ userId: user.id, now: new Date() }),
    canUsePublicSide(),
    isAdminAccount(user.id),
  ]);
  const shownGroups = groups.slice(0, GROUPS_SHOWN);
  const [covers, groupCovers] = await Promise.all([
    loadCovers({ kind: "event", ids: nextUp.map(({ event }) => event.id) }),
    loadCovers({ kind: "group", ids: shownGroups.map(({ id }) => id) }),
  ]);
  const hosted = host?.eventsHosted ?? 0;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14">
      <PersonRecord
        name={user.name}
        email={user.email}
        image={user.image ?? null}
        pictureControl={<EditPicture hasPicture={Boolean(user.image)} locale={locale} />}
        locale={locale}
        counts={[
          { label: copy.eventsAttended, count: eventsAttended },
          { label: copy.groups.count, count: groups.length },
          // Only for someone who hosts: a zero there says nothing to anyone else.
          ...(hosted > 0
            ? [
                { label: words.eventsHosted, count: hosted },
                { label: words.guestsCheckedIn, count: host?.guestsCheckedIn ?? 0 },
              ]
            : []),
        ]}
      >
        <p className="text-base text-muted">{words.onMedaSince(formatMonthYear(new Date(user.createdAt).toISOString(), locale))}</p>
      </PersonRecord>

      <div className="grid content-start gap-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <section aria-labelledby="next-title" className="grid gap-3">
          <SectionHeading id="next-title" title={copy.nextUp.title} more={nextUp.length > 0 ? { href: SIGNED_IN_ROUTES.myEvents, text: copy.nextUp.seeAll } : undefined} />
          {nextUp.length > 0 ? (
            <ul className="grid gap-1">
              {nextUp.map((item) => (
                <EventLine
                  key={item.event.id}
                  event={item.event}
                  cover={covers.get(item.event.id) ?? null}
                  href={nextUpHref(item)}
                  value={<MyPart item={item} locale={locale} />}
                  locale={locale}
                />
              ))}
            </ul>
          ) : (
            <EmptyState Icon={TicketIcon} heading="h3" title={MY_EVENTS_COPY[locale].empty.title} body={MY_EVENTS_COPY[locale].empty.body}>
              {canBrowse ? (
                <Link href={EVENT_SEARCH_PATH} className={actionClassName("primary")}>
                  {MY_EVENTS_COPY[locale].empty.browse}
                </Link>
              ) : null}
            </EmptyState>
          )}
        </section>

        <section aria-labelledby="groups-title" className="grid gap-3">
          <SectionHeading id="groups-title" title={copy.groups.title} more={{ href: SIGNED_IN_ROUTES.myGroups, text: groups.length > 0 ? copy.groups.seeAll : copy.groups.start }} />
          {shownGroups.length > 0 ? (
            <ul className="grid gap-1">
              {shownGroups.map((group) => (
                <GroupLine key={group.id} group={group} cover={groupCovers.get(group.id) ?? null} locale={locale} />
              ))}
            </ul>
          ) : (
            <p className="text-base text-muted">{copy.groups.empty}</p>
          )}
        </section>
      </div>

      {/* After the events on a phone, where the header has no account menu; under the name on wide screens. */}
      <div className="grid content-start gap-2 lg:col-start-1 lg:row-start-2">
        <ul className="border-t border-rule">
          <ListRow title={menu.settings} detail={copy.settingsDetail} href={SIGNED_IN_ROUTES.settings} />
          {canBrowse ? <ListRow title={menu.hostEvent} href={SIGNED_IN_ROUTES.newEvent} /> : null}
          {canBrowse && host?.hasPublicProfile ? <ListRow title={copy.publicProfile.see} detail={copy.publicProfile.shown} href={personPath(user.id)} /> : null}
          {isAdmin ? <ListRow title={menu.admin} href={ADMIN_ROUTES.home} /> : null}
        </ul>
        <SignOutForm
          className="md:hidden"
          buttonClassName="min-h-12 w-full rounded-lg text-left text-lg font-semibold text-muted focus-visible:outline-2 focus-visible:outline-ink"
        />
      </div>
    </div>
  );
}
