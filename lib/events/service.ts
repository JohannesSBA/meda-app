import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import type { NewEventInput } from "@/lib/events/new-event";
import { getEventDetails, insertEvent } from "@/lib/events/queries";
import { rememberPerson } from "@/lib/people/queries";

/**
 * One event's details for its page and its metadata. Wrapped in React's `cache` so the page and
 * `generateMetadata` share one query per request; failures are reported with the event id.
 */
export const loadEventDetails = cache(
  withErrorReporting(
    (eventId: string) => ({ operation: "events.details", details: { eventId } }),
    async (eventId: string) => {
      // Spots held depend on the clock (pending holds expire), so read it at request time.
      await io();
      return getEventDetails(getDb(), eventId, new Date());
    },
  ),
);

/**
 * Publishes an event hosted by `host` (issue #26): remembers the host's name so the event page
 * can show it, and stores the event, in one transaction. Returns the new event's id.
 */
export const hostEvent = withErrorReporting(
  ({ host }: { host: { id: string; name: string }; input: NewEventInput; now: Date }) => ({
    operation: "events.create",
    userId: host.id,
  }),
  ({ host, input, now }: { host: { id: string; name: string }; input: NewEventInput; now: Date }) =>
    getDb().transaction(async (tx) => {
      await rememberPerson(tx, { userId: host.id, name: host.name, now });
      return insertEvent(tx, { organizerId: host.id, input });
    }),
);
