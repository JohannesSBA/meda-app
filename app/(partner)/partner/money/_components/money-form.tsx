"use client";

import { useActionState, type ReactNode } from "react";
import type { MoneyFormState } from "@/app/(partner)/partner/money/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { submitInPlace } from "@/components/ui/submit-in-place";
import { ActionToast } from "@/components/ui/toaster";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { MONEY_COPY } from "@/lib/money-copy";
import { MONEY_CATEGORIES, MONEY_LIMITS, type MoneyField, type MoneyKind } from "@/lib/money/rules";
import { DIRECT_PAYMENT_METHODS } from "@/lib/payments/direct-rules";

type InputProps = { id: string; name: string; className: string; "aria-invalid"?: boolean; "aria-describedby"?: string };

/** One labelled field, with its error tied to it for screen readers. */
function Field({ name, label, error = null, children }: { name: MoneyField | "spaceId"; label: string; error?: string | null; children: (props: InputProps) => ReactNode }) {
  const id = `money-${name}`;
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children({ id, name, className: FIELD, ...fieldErrorProps(id, error) })}
      <FieldError of={id} message={error} />
    </div>
  );
}

type MoneyFormProps = {
  kind: MoneyKind;
  spaces: readonly { id: string; name: string }[];
  today: string;
  action: (previous: MoneyFormState, formData: FormData) => Promise<MoneyFormState>;
};

/** Writes down something the venue paid for, or money it earned outside its bookings (MED-62). */
export function MoneyForm({ kind, spaces, today, action }: MoneyFormProps) {
  const locale = useLocale();
  const copy = MONEY_COPY[locale];
  const [state, formAction, isPending] = useActionState(action, null);
  const errorOf = (field: MoneyField) => (state?.errors[field] ? copy.errors.fields[field] : null);
  return (
    <form action={formAction} onSubmit={submitInPlace(formAction)} className="grid max-w-2xl gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="category" label={copy.form.category} error={errorOf("category")}>
          {(props) => (
            <select defaultValue="" {...props}>
              <option value="">{copy.form.choose}</option>
              {MONEY_CATEGORIES[kind].map((category) => (
                <option key={category} value={category}>
                  {copy.categories[category]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="amount" label={copy.form.amount} error={errorOf("amount")}>
          {({ className, ...props }) => <input type="text" inputMode="decimal" autoComplete="off" className={`${className} tabular-nums`} {...props} />}
        </Field>
        <Field name="day" label={copy.form.day} error={errorOf("day")}>
          {(props) => <input type="date" max={today} defaultValue={today} {...props} />}
        </Field>
        <Field name="method" label={copy.form.method} error={errorOf("method")}>
          {(props) => (
            <select defaultValue={DIRECT_PAYMENT_METHODS[0]} {...props}>
              {DIRECT_PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {DIRECT_PAYMENT_COPY[locale].methods[method]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {spaces.length > 0 ? (
        <Field name="spaceId" label={copy.form.pitch}>
          {(props) => (
            <select defaultValue="" {...props}>
              <option value="">{copy.form.wholeVenue}</option>
              {spaces.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}
      <Field name="note" label={copy.form.note} error={errorOf("note")}>
        {(props) => <input type="text" autoComplete="off" maxLength={MONEY_LIMITS.noteMax} {...props} />}
      </Field>
      <ActionToast state={state} />
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.form.saving : copy.form.save}
      </ActionButton>
    </form>
  );
}
