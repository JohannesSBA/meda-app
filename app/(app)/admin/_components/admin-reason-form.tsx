"use client";

import { startTransition, useActionState, useId } from "react";
import type { AdminFieldState } from "@/app/(app)/admin/actions";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { ADMIN_REASON_MAX } from "@/lib/admin/rules";
import { useLocale } from "@/lib/i18n/locale-context";
import { fieldErrorOf } from "@/lib/toasts/queue";

const FIELD =
  "min-h-12 rounded-lg border border-rule bg-paper px-4 text-base font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

type AdminReasonFormProps = {
  action: (previous: AdminFieldState, formData: FormData) => Promise<AdminFieldState>;
  /** Hidden inputs the action needs, such as the account and the search to go back to. */
  hidden: Record<string, string>;
  /** The name the admin must type to confirm a delete; none for a ban. */
  confirmName?: string;
  submit: string;
};

/**
 * A ban or delete, with the reason the admin log keeps and, for a delete, the name typed to
 * confirm. A missing reason or a mistyped name shows beside its field; every other result goes
 * back to the search with a notice.
 */
export function AdminReasonForm({ action, hidden, confirmName, submit }: AdminReasonFormProps) {
  const copy = ADMIN_COPY[useLocale()];
  const [state, formAction, pending] = useActionState(action, null);
  const id = useId();
  const reasonId = `${id}-reason`;
  const reasonHintId = `${id}-reason-hint`;
  const confirmId = `${id}-confirm`;
  const reasonError = fieldErrorOf(state, "reason");
  const confirmError = fieldErrorOf(state, "confirm");

  // Submitted by hand rather than through `action`, because React resets a form after its action
  // runs, which would wipe the reason and the name the admin is about to fix.
  function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={send} className="grid gap-3">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="grid gap-1">
        <label htmlFor={reasonId} className="text-base font-medium">
          {copy.reason}
        </label>
        <textarea id={reasonId} name="reason" required maxLength={ADMIN_REASON_MAX} rows={2} {...fieldErrorProps(reasonId, reasonError, reasonHintId)} className={`${FIELD} py-3`} />
        <span id={reasonHintId} className="text-sm text-muted">
          {copy.reasonHint}
        </span>
        <FieldError of={reasonId} message={reasonError} />
      </div>
      {confirmName === undefined ? null : (
        <div className="grid gap-1">
          <label htmlFor={confirmId} className="text-base font-medium">
            {copy.confirm(confirmName)}
          </label>
          <input id={confirmId} name="confirm" required autoComplete="off" spellCheck={false} {...fieldErrorProps(confirmId, confirmError)} className={FIELD} />
          <FieldError of={confirmId} message={confirmError} />
        </div>
      )}
      <ActionButton type="submit" disabled={pending} className="justify-self-start">
        {submit}
      </ActionButton>
    </form>
  );
}
