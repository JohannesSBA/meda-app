"use server";

import { redirect } from "next/navigation";
import { addEventFromForm, typedEvent } from "@/app/(partner)/partner/events/new/add-from-form";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import type { NewEventFormState } from "@/lib/events/new-event";
import { partnerEventPath } from "@/lib/routes";

/** Adds an event to the partner of the signed-in person, then opens it. `hostEvent` checks the membership and pause. */
export const addPartnerEventAction = withErrorReporting(
  { operation: "organizations.add_event_action" },
  async (_previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { errors: {}, ...typedEvent(formData), formError: blocked };
    const result = await addEventFromForm(user.id, formData);
    return "eventId" in result ? redirect(partnerEventPath(result.eventId)) : result;
  },
);
