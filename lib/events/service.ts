import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { getEventDetails } from "@/lib/events/queries";

/**
 * One event's details for its page and its metadata. Wrapped in React's `cache` so the page and
 * `generateMetadata` share one query per request; failures are reported with the event id.
 */
export const loadEventDetails = cache(
  withErrorReporting(
    (eventId: string) => ({ operation: "events.details", details: { eventId } }),
    (eventId: string) => getEventDetails(getDb(), eventId),
  ),
);
