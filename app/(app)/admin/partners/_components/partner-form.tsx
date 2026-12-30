"use client";

import { useActionState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast } from "@/components/ui/toaster";
import { ADMIN_PARTNERS_COPY } from "@/lib/admin-partners-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_LIMITS, type DealField, type PartnerField, type PartnerFormState } from "@/lib/organizations/partner-form";
import { DEAL_PERIODS } from "@/lib/organizations/rules";

type PartnerFormProps = {
  action: (previous: PartnerFormState, formData: FormData) => Promise<PartnerFormState>;
  /** The deal as it is, when changing one. A new partner's form also asks for the owner's email. */
  initial?: Record<DealField, string>;
};

/** A partner's name and deal, checked again on the server. */
export function PartnerForm({ action, initial }: PartnerFormProps) {
  const copy = ADMIN_PARTNERS_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(action, null);
  const value = (field: PartnerField) => state?.values[field] ?? (field === "email" ? undefined : initial?.[field]);

  /** Ties a field to its hint and error for screen readers. */
  const described = (field: PartnerField, hasHint = false) => ({
    "aria-invalid": state?.errors[field] ? true : undefined,
    "aria-describedby": [hasHint ? `${field}-hint` : null, state?.errors[field] ? `${field}-error` : null].filter(Boolean).join(" ") || undefined,
  });
  const message = (field: PartnerField, hint?: string) => {
    const error = state?.errors[field];
    return (
      <>
        {hint ? (
          <p id={`${field}-hint`} className="text-sm text-muted">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={`${field}-error`} className="text-sm font-medium text-clay">
            {copy.fieldErrors[error]}
          </p>
        ) : null}
      </>
    );
  };

  return (
    <form action={formAction} className="grid max-w-2xl gap-5" noValidate>
      <ActionToast state={state} read={(result) => result && { kind: "error", text: copy.formErrors[result.formError] }} />
      <div className="grid gap-2">
        <label htmlFor="name" className={LABEL}>
          {copy.form.name}
        </label>
        <input id="name" name="name" type="text" autoComplete="off" maxLength={PARTNER_LIMITS.nameMax} defaultValue={value("name")} className={FIELD} {...described("name")} />
        {message("name")}
      </div>
      {initial ? null : (
        <div className="grid gap-2">
          <label htmlFor="email" className={LABEL}>
            {copy.form.email}
          </label>
          <input id="email" name="email" type="email" autoComplete="off" maxLength={PARTNER_LIMITS.emailMax} defaultValue={value("email")} className={FIELD} {...described("email", true)} />
          {message("email", copy.form.emailHint)}
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <label htmlFor="amountEtb" className={LABEL}>
            {copy.form.amountEtb}
          </label>
          <input id="amountEtb" name="amountEtb" type="text" inputMode="decimal" autoComplete="off" defaultValue={value("amountEtb")} className={`${FIELD} tabular-nums`} {...described("amountEtb")} />
          {message("amountEtb")}
        </div>
        <div className="grid content-start gap-2">
          <label htmlFor="period" className={LABEL}>
            {copy.form.period}
          </label>
          {/* Keyed by its value: React's form reset after an action would otherwise drop the choice. */}
          <select key={value("period") ?? ""} id="period" name="period" defaultValue={value("period") ?? "month"} className={FIELD} {...described("period")}>
            {DEAL_PERIODS.map((period) => (
              <option key={period} value={period}>
                {copy.form.periods[period]}
              </option>
            ))}
          </select>
          {message("period")}
        </div>
      </div>
      <div className="grid gap-2">
        <label htmlFor="paidUntil" className={LABEL}>
          {copy.form.paidUntil}
        </label>
        <input id="paidUntil" name="paidUntil" type="date" defaultValue={value("paidUntil")} className={FIELD} {...described("paidUntil", true)} />
        {message("paidUntil", copy.form.paidUntilHint)}
      </div>
      <div className="grid gap-2">
        <label htmlFor="notes" className={LABEL}>
          {copy.form.notes}
        </label>
        <textarea id="notes" name="notes" rows={3} maxLength={PARTNER_LIMITS.notesMax} defaultValue={value("notes")} className={FIELD} {...described("notes", true)} />
        {message("notes", copy.form.notesHint)}
      </div>
      <ActionButton type="submit" variant={initial ? "quiet" : "primary"} disabled={isPending} className="justify-self-start">
        {initial ? (isPending ? copy.edit.pending : copy.edit.submit) : isPending ? copy.form.pending : copy.form.submit}
      </ActionButton>
    </form>
  );
}
