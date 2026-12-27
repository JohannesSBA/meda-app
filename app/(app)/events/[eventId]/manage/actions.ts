"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { HOST_MESSAGE_MAX } from "@/lib/events/emails";
import { parseNewEvent, parseVisibility, type NewEventFormState } from "@/lib/events/new-event";
import { cancelEvent, cancelLaterEvents, messageGuests, saveEventEdit, saveLaterDatesEdit } from "@/lib/events/service";
import { getLocale } from "@/lib/i18n/server";
import { accountEvent } from "@/lib/limits/rules";
import { refusedByLimit } from "@/lib/limits/service";
import { loadMembership } from "@/lib/organizations/workspace";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { partnerSeriesPath } from "@/lib/routes";
import { SERIES_COPY } from "@/lib/series-copy";
import { parseLaterRepeat, parseRepeat } from "@/lib/series/form";

/** A message under a form: what happened, or what went wrong. */
/** `field` names the input an error is about: it shows beside that field, not in a toast. */
export type ManageNotice = { tone: "idle" | "ok" | "error"; message: string | null; field?: "note" | "confirm" };

async function requireHost() {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

/** Saves the host's edit of the event bound as the first argument, over the later dates of its series too when they picked that (MED-54). */
export const editEventAction = withErrorReporting(
  (...[eventId]: [string, NewEventFormState, FormData]) => ({ operation: "events.edit_action", details: { eventId } }),
  async (eventId: string, _previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
    const user = await requireHost();
    const blocked = await blockedWhileViewingAs();
    const values = Object.fromEntries(formData.entries()) as NonNullable<NewEventFormState>["values"];
    const visibility = parseVisibility(formData);
    const locale = await getLocale();
    // Only for later dates of a series: how they repeat, kept through every refusal.
    const later = formData.get("scope") === "later" ? parseLaterRepeat(formData, locale) : null;
    const repeat = later ? { values: parseRepeat(formData), errors: later.ok ? {} : later.errors } : undefined;
    if (blocked) return { errors: {}, values, visibility, repeat, formError: blocked };
    const now = new Date();
    const copy = MANAGE_COPY[locale];
    const parsed = parseNewEvent(formData, now, { editing: true, locale });
    if (!parsed.ok) return { ...parsed.state, visibility, repeat };

    if (later && repeat) {
      if (!later.ok) return { errors: {}, values, visibility, repeat };
      const saved = await saveLaterDatesEdit({ eventId, hostId: user.id, input: parsed.input, visibility, repeats: later.repeats, now, locale });
      // The date itself may be gone, so show the series: the old one while it has dates to move or cancel.
      if (saved.ok) redirect(partnerSeriesPath(saved.leftOverIn ?? saved.seriesId));
      if ("errors" in saved) return { errors: saved.errors, values, visibility, repeat };
      const words = SERIES_COPY[locale];
      if (saved.reason === "no-dates") return { errors: {}, values, visibility, repeat: { ...repeat, errors: { endsOn: words.form.errors.noDates } } };
      return { errors: {}, values, visibility, repeat, formError: words.change.refusals[saved.reason] };
    }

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
    if (!note.trim()) return { tone: "error", message: copy.messageEmpty(HOST_MESSAGE_MAX), field: "note" };
    const isPartner = (await loadMembership(user.id)) !== null;
    const limited = await refusedByLimit("messageGuests", { accountEvent: accountEvent(user.id, eventId) }, { isPartner });
    if (limited) return { tone: "error", message: limited };
    const result = await messageGuests({ eventId, hostId: user.id, note, now: new Date() });
    if (!result.ok) {
      return result.reason === "empty" ? { tone: "error", message: copy.messageEmpty(HOST_MESSAGE_MAX), field: "note" } : { tone: "error", message: copy.refusals["not-host"] };
    }
    return { tone: "ok", message: copy.sent(result.sent) };
  },
);

export const cancelEventAction = withErrorReporting(
  (...[eventId]: [string, ManageNotice, FormData]) => ({ operation: "events.cancel_action", details: { eventId } }),
  async (eventId: string, _previous: ManageNotice, formData: FormData): Promise<ManageNotice> => {
    const locale = await getLocale();
    const copy = MANAGE_COPY[locale];
    const user = await requireHost();
    // Cancelling owes every paid guest a refund, so a support viewing session can't do it.
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { tone: "error", message: blocked };
    if (formData.get("confirm") !== "yes") return { tone: "error", message: copy.cancelConfirmMissing, field: "confirm" };
    const request = { eventId, hostId: user.id, now: new Date() };
    if (formData.get("scope") === "later") {
      const cancelled = await cancelLaterEvents(request);
      if (!cancelled.ok) return { tone: "error", message: SERIES_COPY[locale].change.refusals[cancelled.reason] };
    } else {
      const result = await cancelEvent(request);
      if (!result.ok) return { tone: "error", message: copy.refusals[result.reason] };
    }
    refresh();
    return { tone: "ok", message: copy.cancelledNotice };
  },
);
