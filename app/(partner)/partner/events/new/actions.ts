"use server";

import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { parseVisibility, type NewEventFormState } from "@/lib/events/new-event";
import { hostEvent } from "@/lib/events/service";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { loadMembership } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { partnerEventPath } from "@/lib/routes";
import { parseRepeat, parseRepeatingEvent } from "@/lib/series/form";

/** Adds an event to the partner of the signed-in person, then opens it. `hostEvent` checks the membership and pause. */
export const addPartnerEventAction = withErrorReporting(
  { operation: "organizations.add_event_action" },
  async (_previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const values = Object.fromEntries(formData.entries()) as NonNullable<NewEventFormState>["values"];
    const visibility = parseVisibility(formData);
    const blocked = await blockedWhileViewingAs();
    const kept = { values, visibility, repeat: { values: parseRepeat(formData), errors: {} } };
    if (blocked) return { errors: {}, ...kept, formError: blocked };

    const now = new Date();
    const locale = await getLocale();
    const parsed = parseRepeatingEvent(formData, now, locale);
    if (!parsed.ok) return { ...parsed.state, visibility };
    const isPartner = (await loadMembership(user.id)) !== null;
    const limited = await refusedByLimit("newEvent", { account: user.id }, { isPartner });
    if (limited) return { errors: {}, ...kept, formError: limited };
    const result = await hostEvent({ host: { id: user.id }, input: parsed.input, now, asPartner: true, visibility, repeats: parsed.repeats, locale });
    if (result.ok) redirect(partnerEventPath(result.eventId));
    if (result.reason === "cannot-sell") return { errors: result.errors, ...kept };
    // A partner's event never has a group, so only a rule change could bring this answer here.
    if (result.reason === "not-organizer") return { errors: {}, ...kept, formError: EVENT_FORM_COPY[locale].group.notOrganizer };
    return { errors: {}, ...kept, formError: PARTNER_WORKSPACE_COPY[locale].newEvent.refusals[result.reason] };
  },
);
