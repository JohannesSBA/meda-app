import Link from "next/link";
import { notFound } from "next/navigation";
import { EventGrid } from "@/app/(app)/_components/event-grid";
import { PersonRecord } from "@/app/(app)/_components/person-record";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { ViewLinks } from "@/components/ui/view-links";
import { getSignedInUser } from "@/lib/auth/server";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { loadHostedCards } from "@/lib/events/browse";
import { AFTER_PARAM, parseEventCursor } from "@/lib/events/cursor";
import type { HostedView } from "@/lib/events/queries";
import { formatMonthYear } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { HOSTED_VIEW_PARAM, isPersonId, parseHostedView } from "@/lib/people/rules";
import { loadPublicProfile } from "@/lib/people/service";
import { canUsePublicSide } from "@/lib/public-side";
import { PERSON_COPY } from "@/lib/person-copy";
import { hostedEventsApi, personPath, SIGNED_IN_ROUTES } from "@/lib/routes";

/** A host as anyone sees them: who they are, their record on Meda, and their public events. */
export async function PersonProfile({ params, searchParams }: Pick<PageProps<"/people/[userId]">, "params" | "searchParams">) {
  const [{ userId }, search, viewer, locale] = await Promise.all([params, searchParams, getSignedInUser(), getLocale()]);
  const person = isPersonId(userId) && (await canUsePublicSide()) ? await loadPublicProfile(userId) : null;
  if (!person) notFound();

  const copy = PERSON_COPY[locale];
  const words = EVENT_PAGE_COPY[locale].hostCard;
  const since = person.onMedaSince.toISOString();
  const after = parseEventCursor(search[AFTER_PARAM]);

  // Opens on what's coming up, or on past events when nothing is.
  const asked = parseHostedView(search[HOSTED_VIEW_PARAM]);
  let view: HostedView = asked ?? "upcoming";
  let first = await loadHostedCards({ hostId: userId, view, after });
  if (!asked && first.events.length === 0) {
    view = "past";
    first = await loadHostedCards({ hostId: userId, view, after: null });
  }
  const withView = (path: string, shown: HostedView) => `${path}?${new URLSearchParams({ [HOSTED_VIEW_PARAM]: shown })}`;

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14">
      <div className="grid grid-cols-1 content-start gap-6 lg:sticky lg:top-8 lg:self-start">
        <PersonRecord
          name={person.name}
          image={person.image}
          locale={locale}
          counts={[
            { label: words.eventsHosted, count: person.eventsHosted },
            { label: words.guestsCheckedIn, count: person.guestsCheckedIn },
          ]}
        >
          <p className="text-base text-muted">
            <time dateTime={since}>{words.onMedaSince(formatMonthYear(since, locale))}</time>
          </p>
        </PersonRecord>
        {viewer?.id === userId ? (
          <div className="grid gap-1 border-t border-rule pt-4">
            <p className="text-base">{copy.yours}</p>
            <Link href={SIGNED_IN_ROUTES.profile} className={TEXT_LINK}>
              {copy.edit}
            </Link>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 content-start gap-6">
        <ViewLinks
          label={copy.views.label}
          links={(["upcoming", "past"] as const).map((shown) => ({ href: withView(personPath(userId), shown), text: copy.views[shown], isCurrent: shown === view }))}
        />
        {first.events.length > 0 ? (
          <EventGrid first={first} source={withView(hostedEventsApi(userId), view)} pageHref={withView(personPath(userId), view)} columns="beside" />
        ) : (
          <p className="border-t border-rule pt-6 text-lg">{view === "upcoming" ? copy.noUpcoming : copy.noPast}</p>
        )}
      </div>
    </div>
  );
}
