import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventCard } from "@/app/(app)/_components/event-card";
import { EVENT_GRIDS } from "@/app/(app)/_components/event-grid-styles";
import { EventLine } from "@/app/(app)/_components/event-line";
import { GroupLine } from "@/app/(app)/_components/group-line";
import { CompassIcon } from "@/app/(app)/_components/icons";
import { MyPart } from "@/app/(app)/_components/my-part";
import { NextEventCard } from "@/app/(app)/dashboard/_components/next-event-card";
import { actionClassName } from "@/components/ui/action-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeading } from "@/components/ui/section-heading";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { nextUpHref } from "@/lib/dashboard/rules";
import { loadDashboard } from "@/lib/dashboard/service";
import { loadGoing } from "@/lib/events/browse";
import { toEventCard } from "@/lib/events/cards";
import { getLocale } from "@/lib/i18n/server";
import { loadCovers } from "@/lib/pictures/service";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH, SIGNED_IN_ROUTES } from "@/lib/routes";

/** The signed-in person's dashboard. It opens with their next event; after it come the rest, events they could join, and their groups. */
export async function DashboardView() {
  const [user, locale] = await Promise.all([getSignedInUser(), getLocale()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);
  const copy = DASHBOARD_COPY[locale];

  // What's next depends on the current time: read it per request, never in a prerender.
  await io();
  const canBrowse = await canUsePublicSide();
  const { nextUp, soon, groups } = await loadDashboard({ userId: user.id, now: new Date(), canBrowse });
  const [next, ...later] = nextUp;
  const soonIds = (soon ?? []).map(({ event }) => event.id);
  const [covers, groupCovers, going] = await Promise.all([
    loadCovers({ kind: "event", ids: [...nextUp.map(({ event }) => event.id), ...soonIds] }),
    loadCovers({ kind: "group", ids: groups.map(({ id }) => id) }),
    loadGoing(soonIds),
  ]);

  return (
    <div className="grid gap-8 md:gap-10">
      {next ? (
        <NextEventCard item={next} cover={covers.get(next.event.id) ?? null} locale={locale} />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-1">
            <h1 className="font-title text-4xl break-words md:text-5xl">{copy.greeting(user.name)}</h1>
            <p className="max-w-prose text-lg text-muted">{soon ? copy.next.empty : copy.next.emptyWithoutBrowsing}</p>
          </div>
          {canBrowse ? (
            <nav aria-label={copy.shortcuts.label} className="flex flex-wrap gap-3">
              <Link href={EVENT_SEARCH_PATH} className={actionClassName("primary")}>
                {copy.shortcuts.find}
              </Link>
              <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName("quiet")}>
                {copy.shortcuts.host}
              </Link>
            </nav>
          ) : null}
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
        <div className="grid content-start gap-10">
          {later.length > 0 ? (
            <section aria-labelledby="later" className="grid gap-3">
              <SectionHeading id="later" title={copy.later.title} more={{ href: SIGNED_IN_ROUTES.myEvents, text: copy.later.seeAll }} />
              <ul className="grid gap-1">
                {later.map((item) => (
                  <EventLine key={item.event.id} event={item.event} cover={covers.get(item.event.id) ?? null} href={nextUpHref(item)} value={<MyPart item={item} locale={locale} />} locale={locale} />
                ))}
              </ul>
            </section>
          ) : null}

          {soon ? (
            <section aria-labelledby="soon" className="grid gap-3">
              <SectionHeading id="soon" title={copy.soon.title} more={{ href: EVENT_SEARCH_PATH, text: copy.soon.seeAll }} />
              {soon.length > 0 ? (
                <ul className={EVENT_GRIDS.beside}>
                  {soon.map(({ event }) => (
                    <li key={event.id}>
                      <EventCard event={toEventCard(event, covers.get(event.id) ?? null, going.get(event.id))} locale={locale} titleAs="h3" />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState Icon={CompassIcon} heading="h3" title={copy.soon.emptyTitle} body={copy.soon.empty}>
                  {next ? (
                    <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName("quiet")}>
                      {copy.shortcuts.host}
                    </Link>
                  ) : null}
                </EmptyState>
              )}
            </section>
          ) : null}
        </div>

        <div className="grid content-start gap-10">
          <section aria-labelledby="groups" className="grid gap-3">
            <SectionHeading id="groups" title={copy.groups.title} more={{ href: SIGNED_IN_ROUTES.myGroups, text: groups.length > 0 ? copy.groups.seeAll : copy.groups.start }} />
            {groups.length > 0 ? (
              <ul className="grid gap-1">
                {groups.map((group) => (
                  <GroupLine key={group.id} group={group} cover={groupCovers.get(group.id) ?? null} locale={locale} />
                ))}
              </ul>
            ) : (
              <p className="max-w-prose text-base text-muted">{copy.groups.empty}</p>
            )}
          </section>
          {next && canBrowse ? (
            <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName("quiet", "justify-self-start")}>
              {copy.shortcuts.host}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
