import Image from "next/image";
import Link from "next/link";
import { MyPart } from "@/app/(app)/_components/my-part";
import { actionClassName } from "@/components/ui/action-styles";
import { LeadCard } from "@/components/ui/lead-card";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { nextUpHref } from "@/lib/dashboard/rules";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import type { MyEvent } from "@/lib/events/rules";
import { formatShortDate, formatTimeRange } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { directionsUrl } from "@/lib/maps/links";
import { checkInPath } from "@/lib/routes";
import { TICKET_COPY } from "@/lib/ticket-copy";

/** What the person is going to next, with the one thing they need for it: their ticket, the payment, or managing it. */
export function NextEventCard({ item, cover, locale }: { item: MyEvent; cover: string | null; locale: Locale }) {
  const { event, role } = item;
  const copy = DASHBOARD_COPY[locale].next;
  const words = EVENT_PAGE_COPY[locale];
  const iso = event.startsAt.toISOString();
  const isHosting = role.kind === "hosting";
  const action = isHosting ? words.actions.manage : role.status === "confirmed" ? TICKET_COPY[locale].showTicket : copy.pay;
  return (
    <LeadCard labelledBy="next-event" actionsBeside>
      <div className="grid min-w-0 gap-1">
        {/* Stored files are already resized and cached for good, so the optimizer has nothing to add. */}
        {cover ? <Image src={cover} alt="" width={960} height={384} unoptimized className="mb-2 aspect-[5/2] w-full rounded-xl bg-rule/40 object-cover md:hidden" /> : null}
        <p className="text-base text-muted">{copy.label}</p>
        <h1 id="next-event" className="font-title text-4xl break-words md:text-5xl">
          {event.title}
        </h1>
        <p className="pt-1 text-lg font-semibold tabular-nums">
          <time dateTime={iso}>
            {formatShortDate(iso, locale)}, {formatTimeRange(iso, event.durationMinutes, locale)}
          </time>
        </p>
        <p className="text-base break-words text-muted">
          {event.venue}, {event.area} · <MyPart item={item} locale={locale} />
        </p>
      </div>
      <div className="flex flex-wrap gap-3 max-sm:*:flex-1">
        <Link href={nextUpHref(item)} className={actionClassName("primary")}>
          {action}
        </Link>
        {isHosting ? (
          <Link href={checkInPath(event.id)} className={actionClassName("quiet")}>
            {words.actions.checkIn}
          </Link>
        ) : (
          <a href={directionsUrl(event.latitude, event.longitude)} target="_blank" rel="noopener noreferrer" className={actionClassName("quiet")}>
            {words.directions}
          </a>
        )}
      </div>
    </LeadCard>
  );
}
