import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { signInPathFor } from "@/lib/auth/return-path";
import { SIGN_IN_PATH } from "@/lib/auth/server";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import type { EventViewerRole } from "@/lib/events/rules";
import { checkInPath, eventPath, managePath, SIGNED_IN_ROUTES } from "@/lib/routes";

export type EventActionState = {
  role: EventViewerRole;
  isFinished: boolean;
  isCancelled: boolean;
  /** Started but not finished: guests still see their booking, but nobody can book or cancel. */
  hasStarted: boolean;
  spotsLeft: number;
  eventId: string;
  /** The viewer holds a live booking, so they see it (and can cancel) even when the event is full. */
  hasBooking?: boolean;
  /** A red flag sent the event to Meda (issue #86): not on sale until an admin clears it. */
  inReview?: boolean;
  /** Private (MED-19): of those who don't run it, only guests already booked and Meda's admins get here, and nobody can book. */
  isPrivate?: boolean;
};

/**
 * The event page's main action for whoever is looking: the host sees their events, visitors are
 * asked to sign in, and a finished or full event says so. Guests get `booking` (issue #29).
 */
export function EventAction({
  state,
  booking,
  locale = DEFAULT_LOCALE,
}: {
  state: EventActionState;
  booking?: React.ReactNode;
  locale?: Locale;
}) {
  const copy = EVENT_PAGE_COPY[locale].actions;
  if (state.isCancelled) return <p className="text-lg font-medium">{copy.cancelled}</p>;
  if (state.isFinished) return <p className="text-lg font-medium">{copy.finished}</p>;
  if (state.role === "host") {
    return (
      <div className="grid gap-3">
        <p className="text-lg font-medium">{copy.hosting}</p>
        {state.inReview ? (
          <p role="status" className="max-w-prose rounded-md border border-rule bg-paper px-4 py-3 text-base">
            {copy.hostInReview}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Link href={managePath(state.eventId)} className={actionClassName("primary")}>
            {copy.manage}
          </Link>
          <Link href={checkInPath(state.eventId)} className={actionClassName("quiet")}>
            {copy.checkIn}
          </Link>
          <Link href={SIGNED_IN_ROUTES.myEvents} className={actionClassName("quiet")}>
            {copy.yourEvents}
          </Link>
        </div>
      </div>
    );
  }
  if (state.role === "guest" && state.hasBooking) return booking ?? null;
  if (state.isPrivate) return <p className="text-lg font-medium">{copy.private}</p>;
  if (state.hasStarted) return <p className="text-lg font-medium">{copy.started}</p>;
  if (state.spotsLeft === 0) return <p className="text-lg font-medium">{copy.full}</p>;
  if (state.role === "visitor") {
    if (state.inReview) return <p className="text-lg font-medium">{copy.inReview}</p>;
    return (
      <Link href={signInPathFor(SIGN_IN_PATH, eventPath(state.eventId))} className={actionClassName("primary", "justify-self-start")}>
        {copy.signInToBook}
      </Link>
    );
  }
  return booking ?? null;
}
