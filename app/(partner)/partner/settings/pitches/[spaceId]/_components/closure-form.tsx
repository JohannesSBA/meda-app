"use client";

import { useActionState } from "react";
import { addClosureAction } from "@/app/(partner)/partner/settings/setup-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { CLOSURE_LIMITS } from "@/lib/organizations/space-setup-rules";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

/** Closes a pitch from one moment to another. */
export function ClosureForm({ spaceId, minDate }: { spaceId: string; minDate: string }) {
  const { closures: copy } = SPACE_SETUP_COPY[useLocale()];
  const [state, formAction, isPending] = useActionState(addClosureAction.bind(null, spaceId), null);
  const typed = state && "values" in state ? state.values : undefined;
  const reasonError = fieldErrorOf(state, "reason");
  const ends = [
    { legend: copy.from, date: "fromDate", time: "fromTime" },
    { legend: copy.to, date: "toDate", time: "toTime" },
  ] as const;
  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <label htmlFor="reason" className={LABEL}>
          {copy.reason.label}
        </label>
        <input id="reason" name="reason" type="text" autoComplete="off" maxLength={CLOSURE_LIMITS.reasonMax} defaultValue={typed?.reason} {...fieldErrorProps("reason", reasonError, "reason-hint")} className={FIELD} />
        <p id="reason-hint" className="text-sm text-muted">
          {copy.reason.hint}
        </p>
        <FieldError of="reason" message={reasonError} />
      </div>
      {ends.map(({ legend, date, time }) => (
        <fieldset key={date} className="grid grid-cols-2 gap-3">
          <legend className={`${LABEL} mb-1`}>{legend}</legend>
          <label className="grid gap-1 text-sm text-muted">
            {copy.date}
            <input name={date} type="date" {...fieldErrorProps(date, fieldErrorOf(state, date))} min={date === "toDate" ? minDate : undefined} defaultValue={typed?.[date]} className={FIELD} />
          </label>
          <label className="grid gap-1 text-sm text-muted">
            {copy.time}
            <input name={time} type="time" step={900} defaultValue={typed?.[time]} className={`${FIELD} tabular-nums`} />
          </label>
          <div className="col-span-2 empty:hidden">
            <FieldError of={date} message={fieldErrorOf(state, date)} />
          </div>
        </fieldset>
      ))}
      <ActionToast state={state} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}
