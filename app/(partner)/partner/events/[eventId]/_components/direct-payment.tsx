"use client";

import { useActionState } from "react";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import type { ChangeBookingState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { santimToEtb } from "@/lib/events/new-event";
import { formatEtb } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { fieldErrorOf } from "@/lib/toasts/queue";
import type { RecordedPayment } from "@/lib/payments/direct";
import { DIRECT_PAYMENT_METHODS } from "@/lib/payments/direct-rules";

type PaidDirectlyProps = {
  name: string;
  /** What the whole booking costs; 0 once it's cancelled or gone. */
  dueSantim: number;
  paid: RecordedPayment;
  undoAction: () => Promise<ChangeBookingState>;
};

/** What a guest paid the partner directly, and a way to take the record back. */
export function PaidDirectly({ name, dueSantim, paid, undoAction }: PaidDirectlyProps) {
  const locale = useLocale();
  const copy = DIRECT_PAYMENT_COPY[locale];
  const [undone, submitUndo, isUndoing] = useActionState(undoAction, null);
  const left = dueSantim - paid.amountSantim;
  return (
    <div className="grid w-full gap-1">
      <p aria-live="polite" className="text-base font-medium tabular-nums">
        {copy.paid(formatEtb(paid.amountSantim, locale), paid.method)}
        {left > 0 ? ` ${copy.stillToPay(formatEtb(left, locale))}` : null}
        {dueSantim === 0 ? ` ${copy.gaveBack}` : null}
      </p>
      <form action={submitUndo} className="grid gap-2">
        <ActionButton type="submit" variant="quiet" disabled={isUndoing} aria-label={copy.undoFor(name)} className="justify-self-start">
          {isUndoing ? copy.undoing : copy.undo}
        </ActionButton>
        <ActionToast state={undone} />
      </form>
    </div>
  );
}

type DirectPaymentProps = Omit<PaidDirectlyProps, "paid"> & {
  bookingId: string;
  paid: RecordedPayment | null;
  markAction: (previous: ChangeBookingState, formData: FormData) => Promise<ChangeBookingState>;
};

/** What a guest owes or paid the partner directly, with a way to record it or take it back (MED-35). */
export function DirectPayment({ bookingId, paid, markAction, ...booking }: DirectPaymentProps) {
  return paid ? <PaidDirectly paid={paid} {...booking} /> : <MarkPaid bookingId={bookingId} markAction={markAction} {...booking} />;
}

/** What a guest owes the partner, and a form to record that they paid. */
function MarkPaid({ bookingId, name, dueSantim, markAction }: Pick<DirectPaymentProps, "bookingId" | "name" | "dueSantim" | "markAction">) {
  const locale = useLocale();
  const copy = DIRECT_PAYMENT_COPY[locale];
  const [marked, submitPaid, isSaving] = useActionState(markAction, null);
  const amountId = `amount-${bookingId}`;
  const methodId = `method-${bookingId}`;
  return (
    <div className="grid w-full gap-1">
      <p aria-live="polite" className="text-base font-medium tabular-nums">
        {copy.toPay(formatEtb(dueSantim, locale))}
      </p>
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
                <input
                  id={amountId}
                  name="amountEtb"
                  type="text"
                  inputMode="decimal"
                  defaultValue={santimToEtb(dueSantim)}
                  {...fieldErrorProps(amountId, fieldErrorOf(marked, "amountEtb"))}
                  className={`${FIELD} tabular-nums`}
                />
                <FieldError of={amountId} message={fieldErrorOf(marked, "amountEtb")} />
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
            <ActionToast state={marked} />
          </form>
        </details>
    </div>
  );
}
