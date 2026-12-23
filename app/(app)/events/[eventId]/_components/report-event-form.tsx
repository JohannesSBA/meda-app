"use client";

import { useActionState } from "react";
import { reportEventAction, type ReportFormState } from "@/app/(app)/events/[eventId]/actions";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { fieldErrorOf } from "@/lib/toasts/queue";
import { REPORT_COPY } from "@/lib/report-copy";
import { REPORT_NOTE_MAX, REPORT_REASONS } from "@/lib/reports/rules";

const initialState: ReportFormState = { sent: false, error: null };

const SUMMARY =
  "inline-flex min-h-11 cursor-pointer list-none items-center rounded-md text-base font-semibold text-muted underline underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden";

/**
 * "Report this event" (issue #85), folded away behind its summary so it doesn't compete with
 * booking. `alreadyReported` comes from the server, so a reload says so instead of the form.
 */
export function ReportEventForm({ eventId, alreadyReported }: { eventId: string; alreadyReported: boolean }) {
  const copy = REPORT_COPY[useLocale()];
  const [state, action, pending] = useActionState(reportEventAction, initialState);
  const reasonId = `report-reason-${eventId}`;
  const reasonError = fieldErrorOf(state, "reason");

  if (alreadyReported || state.sent) {
    return (
      <p role="status" className="text-base text-muted">
        {state.sent ? copy.sent : copy.alreadySent}
      </p>
    );
  }

  return (
    <details className="group">
      <summary className={SUMMARY}>{copy.open}</summary>
      <form action={action} className="mt-3 grid max-w-xl gap-4 rounded-lg border border-rule p-4">
        <input type="hidden" name="eventId" value={eventId} />
        <fieldset {...fieldErrorProps(reasonId, reasonError)} className="grid gap-2">
          <legend className="mb-1 text-lg font-semibold">{copy.heading}</legend>
          {REPORT_REASONS.map((reason) => (
            <label key={reason} className="flex min-h-11 items-start gap-3 text-base">
              <input type="radio" name="reason" value={reason} required className="mt-1 size-5 accent-clay" />
              {copy.reasons[reason]}
            </label>
          ))}
          <FieldError of={reasonId} message={reasonError} />
        </fieldset>
        <label className="grid gap-1 text-base font-medium">
          {copy.note}
          <textarea
            name="note"
            maxLength={REPORT_NOTE_MAX}
            rows={3}
            className="rounded-lg border border-rule bg-paper px-4 py-3 text-base font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </label>
        <p className="text-sm text-muted">{copy.help}</p>
        <ActionButton type="submit" variant="quiet" disabled={pending} className="justify-self-start">
          {pending ? copy.sending : copy.send}
        </ActionButton>
        <ActionToast state={state} />
      </form>
    </details>
  );
}
