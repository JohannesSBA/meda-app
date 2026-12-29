"use server";

import { redirect } from "next/navigation";
import { bookPitchFromForm } from "@/app/(partner)/partner/bookings/book-from-form";
import type { RentalFormState } from "@/app/(partner)/partner/bookings/pitch-actions";
import { addEventFromForm, typedEvent } from "@/app/(partner)/partner/events/new/add-from-form";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { rentalValues } from "@/lib/bookings/rental-form";
import { withErrorReporting } from "@/lib/errors";
import type { NewEventFormState } from "@/lib/events/new-event";
import { goOnFromStep, leaveIfSetupIsOff } from "@/lib/organizations/setup-service";
import { setupDonePath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

/** The signed-in person's id. What they may book or add is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

/** Ends setting up on the calendar, on the day of what was just added. */
async function finishOn(ownerId: string, startsAt: Date): Promise<never> {
  await goOnFromStep({ ownerId, step: "first", now: new Date() });
  redirect(setupDonePath(addisAbabaDate(startsAt)));
}

/** Books a pitch as the workspace does and finishes setting up (MED-80). */
export const bookFirstPitchAction = withErrorReporting(
  { operation: "organizations.book_first_pitch_action" },
  async (_previous: RentalFormState, formData: FormData): Promise<RentalFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, errors: {}, values: rentalValues(formData) };
    await leaveIfSetupIsOff();
    const result = await bookPitchFromForm(ownerId, formData);
    return "eventId" in result ? finishOn(ownerId, result.startsAt) : result;
  },
);

/** Adds an event as the workspace does and finishes setting up (MED-80). */
export const addFirstEventAction = withErrorReporting(
  { operation: "organizations.add_first_event_action" },
  async (_previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { errors: {}, ...typedEvent(formData), formError: blocked };
    await leaveIfSetupIsOff();
    const result = await addEventFromForm(ownerId, formData);
    return "eventId" in result ? finishOn(ownerId, result.startsAt) : result;
  },
);
