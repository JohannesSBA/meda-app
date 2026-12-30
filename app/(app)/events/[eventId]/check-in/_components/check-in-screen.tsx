import { notFound, redirect } from "next/navigation";
import { CheckInProblems } from "@/app/(app)/events/[eventId]/check-in/_components/check-in-problems";
import { LiveCheckIn } from "@/app/(app)/events/[eventId]/check-in/_components/live-check-in";
import { BackLink } from "@/components/ui/back-link";
import { getSignedInSession, SIGN_IN_PATH } from "@/lib/auth/server";
import { checkInPath, eventPath } from "@/lib/routes";
import { CHECK_IN_COPY } from "@/lib/ticket-copy";
import { loadCheckInList } from "@/lib/tickets/service";
import { getLocale } from "@/lib/i18n/server";

type Path = (eventId: string) => string;
type Props = { params: Promise<{ eventId: string }>; backPath?: Path; pathFor?: Path };

/** Loads the guest list for whoever runs the event; anyone else gets the not-found screen. `backPath` is the event's own page, `pathFor` this screen's. */
export async function CheckInScreen({ params, backPath = eventPath, pathFor = checkInPath }: Props) {
  const locale = await getLocale();
  const copy = CHECK_IN_COPY[locale];
  const { eventId } = await params;
  const session = await getSignedInSession();
  if (!session) redirect(SIGN_IN_PATH);
  const now = new Date();
  const list = await loadCheckInList({ hostId: session.user.id, eventId, now });
  if (!list) notFound();

  return (
    <>
      <div className="grid gap-2">
        <BackLink href={backPath(eventId)}>{copy.back}</BackLink>
        <p className="text-base text-muted">{copy.title}</p>
        <h1 className="font-title text-4xl break-words md:text-5xl">{list.eventTitle}</h1>
      </div>
      <LiveCheckIn
        event={{ eventId, path: pathFor(eventId), endsAt: list.endsAt.getTime(), savedAt: now.toISOString() }}
        title={list.eventTitle}
        guests={list.guests.map((guest) => ({ ...guest, checkedInAt: guest.checkedInAt?.toISOString() ?? null }))}
        owner={session.impersonatedBy ? null : session.user.id}
      />
      <CheckInProblems problems={list.problems} locale={locale} />
    </>
  );
}
