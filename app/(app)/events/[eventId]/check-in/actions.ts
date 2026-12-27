"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { CHECK_IN_COPY } from "@/lib/ticket-copy";
import { checkInGuest } from "@/lib/tickets/service";

/** What the check-in screen shows after a try: who came in, or why not. */
export type CheckInState = { tone: "idle" | "ok" | "warn" | "error"; message: string | null };

/** Checks in the ticket named by the form's `code` (scanned or typed) or `bookingId` (from the list). */
export const checkInAction = withErrorReporting(
  { operation: "tickets.check_in_action" },
  async (_previous: CheckInState, formData: FormData): Promise<CheckInState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };

    const limited = await refusedByLimit("checkIn", { account: user.id });
    if (limited) return { tone: "error", message: limited };

    const eventId = String(formData.get("eventId") ?? "");
    const code = formData.get("code");
    const bookingId = formData.get("bookingId");
    const ticket = typeof code === "string" && code.trim() ? { code } : { bookingId: typeof bookingId === "string" ? bookingId : "" };

    const result = await checkInGuest({ hostId: user.id, eventId, ticket, now: new Date() });
    refresh();
    const locale = await getLocale();
    const copy = CHECK_IN_COPY[locale];
    if (!result.ok) return { tone: "error", message: copy.refusals[result.reason] };
    if (result.alreadyAt) return { tone: "warn", message: copy.already(result.name, formatTime(result.alreadyAt.toISOString(), locale)) };
    return { tone: "ok", message: copy.welcome(result.name, result.spots) };
  },
);
