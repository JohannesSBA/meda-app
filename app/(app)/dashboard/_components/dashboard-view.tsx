import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventSummary } from "@/app/(app)/_components/event-summary";
import { VerifiedBadge } from "@/app/(app)/_components/verified-badge";
import { actionClassName } from "@/components/ui/action-styles";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { nextUpHref } from "@/lib/dashboard/rules";
import { loadDashboard } from "@/lib/dashboard/service";
import { spotsLeft } from "@/lib/events/rules";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH, eventPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import { loadCovers } from "@/lib/pictures/service";

const TEXT_LINK =
  "justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="grid content-start gap-3">
      <div className="grid gap-0.5">
        <h2 className="text-xl font-semibold">{title}</h2>
        {hint ? <p className="text-base text-muted">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** The signed-in person's dashboard: next events, bookable events soon, and shortcuts with their groups. */
export async function DashboardView() {
  const [user, locale] = await Promise.all([getSignedInUser(), getLocale()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);
  const copy = DASHBOARD_COPY[locale];

  // What's next depends on the current time: read it per request, never in a prerender.
  await io();
  const canBrowse = await canUsePublicSide();
  const view = await loadDashboard({ userId: user.id, now: new Date(), canBrowse });
  const covers = await loadCovers({ kind: "event", ids: [...view.nextUp.map((item) => item.event.id), ...(view.soon ?? []).map(({ event }) => event.id)] });

  return (
    <div className="grid gap-10">
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
        <div className="grid gap-1">
          <h1 className="font-title text-4xl md:text-5xl">{copy.greeting(user.name)}</h1>
          <p className="text-base text-muted">{view.soon ? copy.intro : copy.introWithoutBrowsing}</p>
        </div>
        {canBrowse ? (
          <nav aria-label={copy.shortcuts.label} className="flex flex-wrap gap-3">
            <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName("primary")}>
              {copy.shortcuts.host}
            </Link>
            <Link href={EVENT_SEARCH_PATH} className={actionClassName("quiet")}>
              {copy.shortcuts.find}
            </Link>
          </nav>
        ) : null}
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div className="grid content-start gap-10">
          <Section title={copy.nextUp.title}>
            {view.nextUp.length > 0 ? (
              <>
                <ul className="divide-y divide-rule border-y border-rule">
                  {view.nextUp.map((item) => (
                    <li key={item.event.id}>
                      <EventSummary
                        event={item.event}
                        note={MY_EVENTS_COPY[locale].role(item.role)}
                        cover={covers.get(item.event.id) ?? null}
                        href={nextUpHref(item)}
                        locale={locale}
                      />
                    </li>
                  ))}
                </ul>
                <Link href={SIGNED_IN_ROUTES.myEvents} className={TEXT_LINK}>
                  {copy.nextUp.seeAll}
                </Link>
              </>
            ) : (
              <div className="grid max-w-prose gap-1 border-t border-rule pt-4">
                <p className="text-lg font-semibold">{copy.nextUp.emptyTitle}</p>
                <p className="text-base text-muted">{view.soon ? copy.nextUp.emptyBody : copy.nextUp.emptyWithoutBrowsing}</p>
              </div>
            )}
          </Section>

          {view.soon ? (
            <Section title={copy.soon.title} hint={copy.soon.hint}>
              {view.soon.length > 0 ? (
                <ul className="divide-y divide-rule border-y border-rule">
                  {view.soon.map(({ event, spotsTaken }) => (
                    <li key={event.id}>
                      <EventSummary
                        event={event}
                        note={copy.soon.spotsLeft(spotsLeft(event.capacity, spotsTaken))}
                        cover={covers.get(event.id) ?? null}
                        href={eventPath(event.id)}
                        locale={locale}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="grid max-w-prose gap-1 border-t border-rule pt-4">
                  <p className="text-lg font-semibold">{copy.soon.emptyTitle}</p>
                  <p className="text-base text-muted">{copy.soon.emptyBody}</p>
                </div>
              )}
              <Link href={EVENT_SEARCH_PATH} className={TEXT_LINK}>
                {copy.soon.seeAll}
              </Link>
            </Section>
          ) : null}
        </div>

        <aside className="grid content-start gap-3 lg:border-l lg:border-rule lg:pl-8">
          <Section title={copy.groups.title}>
            {view.groups.length > 0 ? (
              <ul className="divide-y divide-rule border-y border-rule">
                {view.groups.map((group) => (
                  <li key={group.id}>
                    <Link
                      href={`${SIGNED_IN_ROUTES.myGroups}/${group.id}`}
                      className="grid gap-0.5 py-3 transition-colors hover:bg-ink/4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      <span className="text-base font-semibold leading-snug">
                        {group.name}{" "}
                        {group.verifiedAt ? <VerifiedBadge variant="inline" {...GROUPS_COPY[locale].verified} /> : null}
                      </span>
                      <span className="text-sm text-muted">
                        {[GROUPS_COPY[locale].kinds[group.kind].label, GROUPS_COPY[locale].members(group.memberCount)].join(" · ")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="max-w-prose text-base text-muted">{copy.groups.emptyBody}</p>
            )}
            <Link href={SIGNED_IN_ROUTES.myGroups} className={TEXT_LINK}>
              {view.groups.length > 0 ? copy.groups.seeAll : copy.groups.start}
            </Link>
          </Section>
        </aside>
      </div>
    </div>
  );
}
