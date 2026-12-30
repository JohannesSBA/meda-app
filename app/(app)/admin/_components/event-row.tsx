import Link from "next/link";
import { AdminReasonForm } from "@/app/(app)/admin/_components/admin-reason-form";
import { AskFirst } from "@/app/(app)/admin/_components/ask-first";
import { deleteEventAction } from "@/app/(app)/admin/actions";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { ADMIN_COPY } from "@/lib/admin-copy";
import type { AdminEvent } from "@/lib/admin/queries";
import { adminMoment } from "@/lib/admin/when";
import { hasStarted } from "@/lib/events/rules";
import type { Locale } from "@/lib/i18n/locales";
import { eventPath } from "@/lib/routes";

type EventRowProps = { event: AdminEvent; query: string; isOpen: boolean; locale: Locale; now: Date };

/** One event found by a search. Opened, it leads to the event and can delete it. */
export function EventRow({ event, query, isOpen, locale, now }: EventRowProps) {
  const copy = ADMIN_COPY[locale];
  const c = copy.events;
  const started = hasStarted(event, now);
  const host = event.hostName ? c.hostedBy(event.hostName) : event.hostId ? null : c.noHost;
  return (
    <ListRow
      label={event.title}
      isOpen={isOpen}
      onlyOneOf="admin-results"
      title={event.title}
      detail={[adminMoment(event.startsAt, locale), host].filter(Boolean).join(" · ")}
      value={event.cancelledAt ? c.cancelled : event.hostBanned ? c.hostBanned : started ? c.started : null}
      opens={
        <>
          <Link href={eventPath(event.id)} className={LONE_LINK}>
            {copy.seeEvent}
          </Link>
          <p className="font-mono text-sm break-all text-muted">{event.id}</p>
          {event.cancelledAt || started ? null : (
            <AskFirst summary={c.delete} label={c.deleteLabel(event.title)} help={c.deleteHelp}>
              <AdminReasonForm action={deleteEventAction} hidden={{ eventId: event.id, q: query }} confirmName={event.title} submit={c.deleteSubmit} />
            </AskFirst>
          )}
        </>
      }
    />
  );
}
