"use client";

import { useActionState } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import type { ChangeBookingState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { santimToEtb } from "@/lib/events/new-event";
import type { Attendee } from "@/lib/events/manage";
import { formatEtb } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { DIRECT_PAYMENT_METHODS } from "@/lib/payments/direct-rules";

type DirectPaymentProps = {
  bookingId: string;
  name: string;
  /** What the whole booking costs; 0 once it's cancelled. */
  dueSantim: number;
  paid: Attendee["direct"];
  markAction: (previous: ChangeBookingState, formData: FormData) => Promise<ChangeBookingState>;
  undoAction: () => Promise<ChangeBookingState>;
};

/** What a guest owes or paid the partner directly, with a way to record it or take it back (MED-35). */
export function DirectPayment({ bookingId, name, dueSantim, paid, markAction, undoAction }: DirectPaymentProps) {
  const locale = useLocale();
  const copy = DIRECT_PAYMENT_COPY[locale];
  const [marked, submitPaid, isSaving] = useActionState(markAction, null);
  const [undone, submitUndo, isUndoing] = useActionState(undoAction, null);
  const left = dueSantim - (paid?.amountSantim ?? 0);
  const amountId = `amount-${bookingId}`;
  const methodId = `method-${bookingId}`;
  return (
    <div className="grid w-full gap-1">
      <p aria-live="polite" className="text-base font-medium tabular-nums">
        {paid ? copy.paid(formatEtb(paid.amountSantim, locale), paid.method) : copy.toPay(formatEtb(dueSantim, locale))}
        {paid && left > 0 ? ` ${copy.stillToPay(formatEtb(left, locale))}` : null}
        {paid && dueSantim === 0 ? ` ${copy.gaveBack}` : null}
      </p>
      {paid ? (
        <form action={submitUndo} className="grid gap-2">
          <ActionButton type="submit" variant="quiet" disabled={isUndoing} aria-label={copy.undoFor(name)} className="justify-self-start">
            {isUndoing ? copy.undoing : copy.undo}
          </ActionButton>
          <FormStatus state={undone} />
        </form>
      ) : (
        <details>
          <summary aria-label={copy.markPaidFor(name)} className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">
            {copy.markPaid}
          </summary>
          <form action={submitPaid} className="grid gap-4 py-2" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid content-start gap-2">
                <label htmlFor={amountId} className={LABEL}>
                  {copy.amount}
                </label>
                <input id={amountId} name="amountEtb" type="text" inputMode="decimal" defaultValue={santimToEtb(dueSantim)} className={`${FIELD} tabular-nums`} />
              </div>
              <div className="grid content-start gap-2">
                <label htmlFor={methodId} className={LABEL}>
                  {copy.method}
                </label>
                <select id={methodId} name="method" defaultValue={DIRECT_PAYMENT_METHODS[0]} className={FIELD}>
                  {DIRECT_PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {copy.methods[method]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <ActionButton type="submit" variant="quiet" disabled={isSaving} className="justify-self-start">
              {isSaving ? copy.saving : copy.save}
            </ActionButton>
            <FormStatus state={marked} />
          </form>
        </details>
      )}
    </div>
  );
}
