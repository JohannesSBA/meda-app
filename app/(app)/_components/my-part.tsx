import type { MyEvent } from "@/lib/events/rules";
import type { Locale } from "@/lib/i18n/locales";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";

/** The person's part in an event, as the value of its row: hosting it, their spots, or what's still to pay. */
export function MyPart({ item: { event, role }, locale }: { item: MyEvent; locale: Locale }) {
  const copy = MY_EVENTS_COPY[locale].part;
  if (event.cancelledAt) return <span className="font-normal text-muted">{copy.cancelled}</span>;
  if (role.kind === "hosting") return copy.hosting;
  if (role.status === "pending") return <span className="text-clay">{copy.toPay}</span>;
  return copy.spots(role.spots);
}
