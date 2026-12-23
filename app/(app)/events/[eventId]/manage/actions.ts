"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { HOST_MESSAGE_MAX } from "@/lib/events/emails";
import { parseNewEvent, parseVisibility, type NewEventFormState } from "@/lib/events/new-event";
import { cancelEvent, messageGuests, saveEventEdit } from "@/lib/events/service";
import { getLocale } from "@/lib/i18n/server";
import { accountEvent } from "@/lib/limits/rules";
import { refusedByLimit } from "@/lib/limits/service";
import { loadMembership } from "@/lib/organizations/workspace";
import { MANAGE_COPY } from "@/lib/manage-copy";

/** A message under a form: what happened, or what went wrong. */
export type ManageNotice = { tone: "idle" | "ok" | "error"; message: string | null };

async function requireHost() {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

/** Saves the host's edit of the event bound as the first argument. */
export const editEventAction = withErrorReporting(
  (...[eventId]: [string, NewEventFormState, FormData]) => ({ operation: "events.edit_action", details: { eventId } }),
  async (eventId: string, _previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
    const user = await requireHost();
    const blocked = await blockedWhileViewingAs();
    const values = Object.fromEntries(formData.entries()) as NonNullable<NewEventFormState>["values"];
    const visibility = parseVisibility(formData);
    if (blocked) return { errors: {}, values, visibility, formError: blocked };
    const now = new Date();
    const locale = await getLocale();
    const copy = MANAGE_COPY[locale];
    const parsed = parseNewEvent(formData, now, { editing: true, locale });
    if (!parsed.ok) return { ...parsed.state, visibility };

    const result = await saveEventEdit({ eventId, hostId: user.id, input: parsed.input, visibility, now, locale });
    if (!result.ok) {
      return "errors" in result ? { errors: result.errors, values, visibility } : { errors: {}, values, visibility, formError: copy.refusals[result.reason] };
    }
    refresh();
    return null;
  },
);

export const messageGuestsAction = withErrorReporting(
  (...[eventId]: [string, ManageNotice, FormData]) => ({ operation: "events.message_action", details: { eventId } }),
  async (eventId: string, _previous: ManageNotice, formData: FormData): Promise<ManageNotice> => {
    const copy = MANAGE_COPY[await getLocale()];
    const user = await requireHost();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    const note = String(formData.get("note") ?? "");
    if (!note.trim()) return { tone: "error", message: copy.messageEmpty(HOST_MESSAGE_MAX) };
    const isPartner = (await loadMembership(user.id)) !== null;
    const limited = await refusedByLimit("messageGuests", { accountEvent: accountEvent(user.id, eventId) }, { isPartner });
    if (limited) return { tone: "error", message: limited };
    const result = await messageGuests({ eventId, hostId: user.id, note, now: new Date() });
    if (!result.ok) return { tone: "error", message: result.reason === "empty" ? copy.messageEmpty(HOST_MESSAGE_MAX) : copy.refusals["not-host"] };
    return { tone: "ok", message: copy.sent(result.sent) };
  },
);

export const cancelEventAction = withErrorReporting(
  (...[eventId]: [string, ManageNotice, FormData]) => ({ operation: "events.cancel_action", details: { eventId } }),
  async (eventId: string, _previous: ManageNotice, formData: FormData): Promise<ManageNotice> => {
    const copy = MANAGE_COPY[await getLocale()];
    const user = await requireHost();
    // Cancelling owes every paid guest a refund, so a support viewing session can't do it.
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    if (formData.get("confirm") !== "yes") return { tone: "error", message: copy.cancelConfirm };
    const result = await cancelEvent({ eventId, hostId: user.id, now: new Date() });
    if (!result.ok) return { tone: "error", message: copy.refusals[result.reason] };
    refresh();
    return { tone: "ok", message: copy.cancelledNotice };
  },
);
