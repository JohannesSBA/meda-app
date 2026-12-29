import "server-only";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { parseVisibility, type NewEventFormState } from "@/lib/events/new-event";
import { hostEvent } from "@/lib/events/service";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { loadMembership } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { parseRepeat, parseRepeatingEvent } from "@/lib/series/form";

type RefusedForm = NonNullable<NewEventFormState>;

/** What was typed, which a refused form keeps. */
export function typedEvent(formData: FormData): Pick<RefusedForm, "values" | "visibility" | "repeat"> {
  return { values: Object.fromEntries(formData.entries()) as RefusedForm["values"], visibility: parseVisibility(formData), repeat: { values: parseRepeat(formData), errors: {} } };
}

/** Adds an event to the partner of `userId` from its form: the new event, or what the form shows when it's refused. `hostEvent` checks the membership and pause. */
export async function addEventFromForm(userId: string, formData: FormData): Promise<{ eventId: string; startsAt: Date } | RefusedForm> {
  const kept = typedEvent(formData);
  const visibility = parseVisibility(formData);
  const now = new Date();
  const locale = await getLocale();
  const parsed = parseRepeatingEvent(formData, now, locale);
  if (!parsed.ok) return { ...parsed.state, visibility };
  const isPartner = (await loadMembership(userId)) !== null;
  const limited = await refusedByLimit("newEvent", { account: userId }, { isPartner });
  if (limited) return { errors: {}, ...kept, formError: limited };
  const result = await hostEvent({ host: { id: userId }, input: parsed.input, now, asPartner: true, visibility, repeats: parsed.repeats, locale });
  if (result.ok) return { eventId: result.eventId, startsAt: parsed.input.startsAt };
  if ("errors" in result) return { errors: result.errors, ...kept };
  // A partner's event never has a group, so only a rule change could bring this answer here.
  if (result.reason === "not-organizer") return { errors: {}, ...kept, formError: EVENT_FORM_COPY[locale].group.notOrganizer };
  return { errors: {}, ...kept, formError: PARTNER_WORKSPACE_COPY[locale].newEvent.refusals[result.reason] };
}
