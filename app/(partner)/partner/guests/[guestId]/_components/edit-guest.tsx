"use client";

import { useActionState } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import { GuestField } from "@/app/(partner)/partner/_components/guest-field";
import type { EditGuestState, EraseGuestState } from "@/app/(partner)/partner/guests/[guestId]/actions";
import { ActionButton } from "@/components/ui/action-button";
import { HAND_BOOKING_LIMITS } from "@/lib/bookings/hand-form";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";

const SUMMARY = "min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay";

type EditGuestProps = {
  /** As the team last saved them, with the phone number written the local way. */
  saved: { name: string; phone: string; email: string; notes: string };
  editAction: (previous: EditGuestState, formData: FormData) => Promise<EditGuestState>;
  eraseAction: () => Promise<EraseGuestState>;
};

/** Corrects what the partner saved about a guest, or erases it when the guest asks. */
export function EditGuest({ saved, editAction, eraseAction }: EditGuestProps) {
  const locale = useLocale();
  const copy = PARTNER_GUESTS_COPY[locale].guest;
  const hints = HAND_BOOKING_COPY[locale];
  const [edited, submitEdit, isSaving] = useActionState(editAction, null);
  const [erased, submitErase, isErasing] = useActionState(eraseAction, null);
  const refused = edited && "error" in edited ? edited : null;
  return (
    <div className="grid gap-1">
      <details>
        <summary className={SUMMARY}>{copy.edit}</summary>
        <form action={submitEdit} className="grid gap-5 py-3" noValidate>
          {/* Keyed by what is saved, so the fields show it after a change. */}
          <div key={JSON.stringify(saved)} className="grid gap-5">
            <GuestField name="name" defaultValue={saved.name} refused={refused}>
              {(props) => <input type="text" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.nameMax} {...props} />}
            </GuestField>
            <GuestField name="phone" hint={hints.phoneHint} defaultValue={saved.phone} refused={refused}>
              {(props) => <input type="tel" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.phoneMax} {...props} />}
            </GuestField>
            <GuestField name="email" defaultValue={saved.email} refused={refused}>
              {(props) => <input type="email" autoComplete="off" maxLength={HAND_BOOKING_LIMITS.emailMax} {...props} />}
            </GuestField>
            <GuestField name="notes" hint={hints.notesHint} defaultValue={saved.notes} refused={refused}>
              {(props) => <textarea rows={3} maxLength={HAND_BOOKING_LIMITS.notesMax} {...props} />}
            </GuestField>
          </div>
          <FormStatus state={edited} />
          <ActionButton type="submit" disabled={isSaving} className="justify-self-start">
            {isSaving ? copy.saving : copy.save}
          </ActionButton>
        </form>
      </details>
      <details>
        <summary className={SUMMARY}>{copy.erase}</summary>
        <form action={submitErase} className="grid gap-3 py-3">
          <p className="text-base">{copy.eraseWarning(saved.name)}</p>
          <ActionButton type="submit" variant="quiet" disabled={isErasing} className="justify-self-start">
            {isErasing ? copy.erasing : copy.eraseConfirm(saved.name)}
          </ActionButton>
          <FormStatus state={erased} />
        </form>
      </details>
    </div>
  );
}
