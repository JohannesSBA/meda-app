import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { AddBookingForm } from "@/app/(partner)/partner/events/[eventId]/_components/add-booking-form";
import { addBookingAction } from "@/app/(partner)/partner/events/[eventId]/actions";
import { BackLink } from "@/components/ui/back-link";
import { hasFinished } from "@/lib/events/rules";
import { loadManageView } from "@/lib/events/service";
import { formatShortDate, formatTime } from "@/lib/format";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { getLocale } from "@/lib/i18n/server";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { partnerEventPath } from "@/lib/routes";

type Props = PageProps<"/partner/events/[eventId]/book">;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(HAND_BOOKING_COPY[locale].add), robots: { index: false } };
}

async function AddBooking({ params }: Pick<Props, "params">) {
  const [{ eventId }, workspace, locale] = await Promise.all([params, requireWorkspace("takeBookings"), getLocale()]);
  const now = new Date();
  const view = await loadManageView({ eventId, hostId: workspace.user.id, now });
  if (!view) notFound();
  const { event, spotsTaken } = view;
  const words = HAND_BOOKING_COPY[locale];
  const iso = event.startsAt.toISOString();
  const refusal = event.cancelledAt ? "cancelled" : hasFinished(event, now) ? "ended" : workspace.pausedAt ? "paused" : null;
  return (
    <div className="grid max-w-2xl gap-8">
      <div className="grid gap-1">
        <BackLink href={partnerEventPath(eventId)}>{event.title}</BackLink>
        <h1 className="font-title text-4xl md:text-5xl">{words.add}</h1>
        <p className="text-lg text-muted tabular-nums">
          {formatShortDate(iso, locale)}, {formatTime(iso, locale)} · {PARTNER_WORKSPACE_COPY[locale].spotsBooked(spotsTaken, event.capacity)}
        </p>
      </div>
      {refusal ? <p className="text-lg">{words.refusals[refusal]}</p> : <AddBookingForm action={addBookingAction.bind(null, eventId)} />}
    </div>
  );
}

/** Books a guest who called or walked in (MED-34). It stays open after one, for the next. */
export default async function AddBookingPage({ params }: Props) {
  return (
    <Screen loading={PARTNER_WORKSPACE_COPY[await getLocale()].loading}>
      <AddBooking params={params} />
    </Screen>
  );
}
