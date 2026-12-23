"use server";

import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { getLocale } from "@/lib/i18n/server";
import { parseNewEvent, type NewEventFormState } from "@/lib/events/new-event";
import { hostEvent } from "@/lib/events/service";
import { refusedByLimit } from "@/lib/limits/service";
import { loadMembership } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { eventPath, partnerEventPath } from "@/lib/routes";
import { isUuid } from "@/lib/uuid";

/** The group a game is for, from the form's hidden field, when an organizer schedules one (issue #34). */
function groupFrom(formData: FormData): { id: string; membersOnly: boolean } | undefined {
  const id = formData.get("groupId");
  if (typeof id !== "string" || !isUuid(id)) return undefined;
  return { id, membersOnly: formData.get("membersOnly") === "yes" };
}

/** Publishes the event with the signed-in person as its host, then opens its page. */
export const createEventAction = withErrorReporting(
  { operation: "events.create_action" },
  async (_previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { errors: {}, values: Object.fromEntries(formData.entries()) as NonNullable<NewEventFormState>["values"], formError: blocked, membersOnly: formData.get("membersOnly") === "yes" };

    const now = new Date();
    const locale = await getLocale();
    const parsed = parseNewEvent(formData, now, { locale });
    // Keep the members-only box as it was, or fixing a typo would quietly publish the game to everyone.
    if (!parsed.ok) return { ...parsed.state, membersOnly: formData.get("membersOnly") === "yes" };

    const isPartner = (await loadMembership(user.id)) !== null;
    const limited = await refusedByLimit("newEvent", { account: user.id }, { isPartner });
    if (limited) return { errors: {}, values: Object.fromEntries(formData.entries()) as NonNullable<NewEventFormState>["values"], formError: limited, membersOnly: formData.get("membersOnly") === "yes" };
    const result = await hostEvent({ host: { id: user.id }, input: parsed.input, now, group: groupFrom(formData), locale });
    if (!result.ok) {
      const values = Object.fromEntries(formData.entries()) as NonNullable<NewEventFormState>["values"];
      const membersOnly = formData.get("membersOnly") === "yes";
      if (result.reason === "cannot-sell") return { errors: result.errors, values, membersOnly };
      const formError = result.reason === "not-organizer" ? EVENT_FORM_COPY[locale].group.notOrganizer : PARTNER_WORKSPACE_COPY[locale].newEvent.refusals[result.reason];
      return { errors: {}, values, formError, membersOnly };
    }
    redirect(result.organizationId ? partnerEventPath(result.eventId) : eventPath(result.eventId));
  },
);
