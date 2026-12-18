import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { SIGN_IN_PATH } from "@/lib/auth/server";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import type { EventViewerRole } from "@/lib/events/rules";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

const copy = EVENT_PAGE_COPY.actions;

export type EventActionState = {
  role: EventViewerRole;
  isFinished: boolean;
  /** Started but not finished: guests still see their booking, but nobody can book or cancel. */
  hasStarted: boolean;
  spotsLeft: number;
  /** The viewer holds a live booking, so they see it (and can cancel) even when the event is full. */
  hasBooking?: boolean;
};

/**
 * The event page's main action for whoever is looking: the host sees their events, visitors are
 * asked to sign in, and a finished or full event says so. Guests get `booking` (issue #29).
 */
export function EventAction({ state, booking }: { state: EventActionState; booking?: React.ReactNode }) {
  if (state.isFinished) return <p className="text-lg font-medium">{copy.finished}</p>;
  if (state.role === "host") {
    return (
      <div className="grid gap-3">
        <p className="text-lg font-medium">{copy.hosting}</p>
        <Link href={SIGNED_IN_ROUTES.myEvents} className={actionClassName("quiet", "justify-self-start")}>
          {copy.yourEvents}
        </Link>
      </div>
    );
  }
  if (state.role === "guest" && state.hasBooking) return booking ?? null;
  if (state.hasStarted) return <p className="text-lg font-medium">{copy.started}</p>;
  if (state.spotsLeft === 0) return <p className="text-lg font-medium">{copy.full}</p>;
  if (state.role === "visitor") {
    return (
      <Link href={SIGN_IN_PATH} className={actionClassName("primary", "justify-self-start")}>
        {copy.signInToBook}
      </Link>
    );
  }
  return booking ?? null;
}
