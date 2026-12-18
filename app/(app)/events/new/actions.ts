"use server";

import { redirect } from "next/navigation";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { parseNewEvent, type NewEventFormState } from "@/lib/events/new-event";
import { hostEvent } from "@/lib/events/service";
import { eventPath } from "@/lib/routes";

/** Publishes the event with the signed-in person as its host, then opens its page. */
export const createEventAction = withErrorReporting(
  { operation: "events.create_action" },
  async (_previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);

    const now = new Date();
    const parsed = parseNewEvent(formData, now);
    if (!parsed.ok) return parsed.state;

    const id = await hostEvent({ host: { id: user.id, name: user.name }, input: parsed.input, now });
    redirect(eventPath(id));
  },
);
