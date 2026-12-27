"use client";

import { useActionState } from "react";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import type { ChangeBookingState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { santimToEtb } from "@/lib/events/new-event";
import { formatEtb, formatShortDate } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { DIRECT_PAYMENT_METHODS, sumPayments, type RecordedPayment } from "@/lib/payments/direct-rules";
import { fieldErrorOf } from "@/lib/toasts/queue";

type PaidDirectlyProps = {
  name: string;
  /** Says how it was paid and what is left, for a payment that stands alone. */
  note?: string | null;
  paid: RecordedPayment;
  undoAction: (paymentId: string) => Promise<ChangeBookingState>;
};

/** One payment a guest made to the partner directly, and a way to take the record back. */
export function PaidDirectly({ name, note, paid, undoAction }: PaidDirectlyProps) {
  const locale = useLocale();
  const copy = DIRECT_PAYMENT_COPY[locale];
  const [undone, submitUndo, isUndoing] = useActionState(() => undoAction(paid.id), null);
  const amount = formatEtb(paid.amountSantim, locale);
  return (
    <div className="grid w-full gap-1">
      <p aria-live="polite" className="text-base font-medium tabular-nums">
        {copy.paid(amount, paid.method)}
        {note ? ` ${note}` : null}
      </p>
      <p className="text-sm text-muted tabular-nums">{formatShortDate(paid.paidAt, locale)}</p>
      <form action={submitUndo} className="grid gap-2">
        <ActionButton type="submit" variant="quiet" disabled={isUndoing} aria-label={copy.undoFor(name, amount)} className="justify-self-start">
          {isUndoing ? copy.undoing : copy.undo}
        </ActionButton>
        <ActionToast state={undone} />
      </form>
    </div>
  );
}

type DirectPaymentsProps = {
  bookingId: string;
  name: string;
  /** What the whole booking costs; 0 once it's cancelled or gone. */
  dueSantim: number;
  payments: readonly RecordedPayment[];
  markAction: (previous: ChangeBookingState, formData: FormData) => Promise<ChangeBookingState>;
  undoAction: PaidDirectlyProps["undoAction"];
};

/** What a guest owes and paid the partner directly (MED-35), in one payment or several (MED-62), with a way to record another or take one back. */
export function DirectPayments({ bookingId, name, dueSantim, payments, markAction, undoAction }: DirectPaymentsProps) {
  const locale = useLocale();
  const copy = DIRECT_PAYMENT_COPY[locale];
  const paidSantim = sumPayments(payments);
  const leftSantim = Math.max(0, dueSantim - paidSantim);
  const rest = dueSantim === 0 ? copy.gaveBack : leftSantim > 0 ? copy.stillToPay(formatEtb(leftSantim, locale)) : null;
  return (
    <div className="grid w-full gap-2">
      {payments.length === 0 ? <p className="text-base font-medium tabular-nums">{copy.toPay(formatEtb(dueSantim, locale))}</p> : null}
      {payments.length === 1 ? <PaidDirectly name={name} note={rest} paid={payments[0]} undoAction={undoAction} /> : null}
      {payments.length > 1 ? (
        <>
          <p aria-live="polite" className="text-base font-medium tabular-nums">
            {copy.paidInParts(formatEtb(paidSantim, locale))}
            {rest ? ` ${rest}` : null}
          </p>
          <ul className="divide-y divide-rule border-y border-rule">
            {payments.map((paid) => (
              <li key={paid.id} className="py-3">
                <PaidDirectly name={name} paid={paid} undoAction={undoAction} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {/* A new payment starts the form over, with what is left then. */}
      {leftSantim > 0 ? <AddPayment key={leftSantim} bookingId={bookingId} name={name} leftSantim={leftSantim} isFirst={payments.length === 0} markAction={markAction} /> : null}
    </div>
  );
}

/** A form to record what a guest paid, filled in with all that is left. */
function AddPayment({ bookingId, name, leftSantim, isFirst, markAction }: Pick<DirectPaymentsProps, "bookingId" | "name" | "markAction"> & { leftSantim: number; isFirst: boolean }) {
  const copy = DIRECT_PAYMENT_COPY[useLocale()];
  const [marked, submitPaid, isSaving] = useActionState(markAction, null);
  const amountId = `amount-${bookingId}`;
  const methodId = `method-${bookingId}`;
  return (
    <details>
      <summary aria-label={isFirst ? copy.markPaidFor(name) : copy.addPaymentFor(name)} className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">
        {isFirst ? copy.markPaid : copy.addPayment}
      </summary>
      <form action={submitPaid} className="grid gap-4 py-2" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <label htmlFor={amountId} className={LABEL}>
              {copy.amount}
            </label>
            <input id={amountId} name="amountEtb" type="text" inputMode="decimal" defaultValue={santimToEtb(leftSantim)} {...fieldErrorProps(amountId, fieldErrorOf(marked, "amountEtb"))} className={`${FIELD} tabular-nums`} />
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
  );
}
