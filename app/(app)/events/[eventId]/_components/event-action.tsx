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
  spotsLeft: number;
};

/**
 * The event page's main action for whoever is looking: the host sees their events, visitors are
 * asked to sign in, and a finished or full event says so. Booking (issue #29) plugs in for guests.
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
