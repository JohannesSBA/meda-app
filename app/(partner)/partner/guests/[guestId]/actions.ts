"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { handBookingValues, parseContact, type HandBookingErrors, type HandBookingValues } from "@/lib/bookings/hand-form";
import { withErrorReporting } from "@/lib/errors";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { getLocale } from "@/lib/i18n/server";
import { editGuest, eraseGuest } from "@/lib/organizations/workspace";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";

/** What the form shows after a submit: what was typed stays when it was refused. */
export type EditGuestState = { notice: string } | { error: string; errors: HandBookingErrors; values: HandBookingValues } | null;
export type EraseGuestState = { error: string } | null;

/** The signed-in person's id. Whether the guest is their partner's is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

export const editGuestAction = withErrorReporting(
  (...[contactId]: [string, EditGuestState, FormData]) => ({ operation: "organizations.edit_guest_action", details: { contactId } }),
  async (contactId: string, _previous: EditGuestState, formData: FormData): Promise<EditGuestState> => {
    const actorId = await requireUserId();
    const values = handBookingValues(formData);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, errors: {}, values };
    const locale = await getLocale();
    const copy = PARTNER_GUESTS_COPY[locale].guest;
    const parsed = parseContact(formData);
    if (!parsed.ok) return { error: HAND_BOOKING_COPY[locale].checkFields, errors: parsed.errors, values };
    const result = await editGuest({ contactId, actorId, contact: parsed.contact, now: new Date() });
    if (!result.ok) return { error: copy.refusals[result.reason], errors: {}, values };
    refresh();
    return { notice: copy.saved };
  },
);

export const eraseGuestAction = withErrorReporting(
  (...[contactId]: [string]) => ({ operation: "organizations.erase_guest_action", details: { contactId } }),
  async (contactId: string): Promise<EraseGuestState> => {
    const actorId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const result = await eraseGuest({ contactId, actorId, now: new Date() });
    if (!result.ok) return { error: PARTNER_GUESTS_COPY[await getLocale()].guest.refusals[result.reason] };
    // The page now says the details are erased, which says it better than a notice.
    refresh();
    return null;
  },
);
