import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckInDesk } from "@/app/(app)/events/[eventId]/check-in/_components/check-in-desk";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { eventPath } from "@/lib/routes";
import { CHECK_IN_COPY } from "@/lib/ticket-copy";
import { loadCheckInList } from "@/lib/tickets/service";
import { getLocale } from "@/lib/i18n/server";

/** Loads the guest list for whoever runs the event; anyone else gets the not-found screen. `backPath` is the event's own page. */
export async function CheckInScreen({ params, backPath = eventPath }: { params: Promise<{ eventId: string }>; backPath?: (eventId: string) => string }) {
  const copy = CHECK_IN_COPY[await getLocale()];
  const { eventId } = await params;
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  const list = await loadCheckInList({ hostId: user.id, eventId, now: new Date() });
  if (!list) notFound();

  return (
    <>
      <div className="grid gap-1">
        <Link
          href={backPath(eventId)}
          className="justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {copy.back}
        </Link>
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="text-lg text-muted">{list.eventTitle}</p>
      </div>
      <p className="font-title text-3xl tabular-nums" aria-live="polite">
        {copy.counter(list.arrived, list.booked)}
      </p>
      <CheckInDesk
        eventId={eventId}
        guests={list.guests.map((guest) => ({ ...guest, checkedIn: guest.checkedInAt !== null }))}
      />
    </>
  );
}
