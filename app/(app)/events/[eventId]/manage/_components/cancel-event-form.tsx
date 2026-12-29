"use client";

import { useActionState, useState } from "react";
import type { ManageNotice } from "@/app/(app)/events/[eventId]/manage/actions";
import { ScopeChoice } from "@/app/(partner)/partner/events/_components/scope-choice";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";
import { SERIES_COPY } from "@/lib/series-copy";
import type { SeriesScope } from "@/lib/series/rules";

const idle: ManageNotice = { tone: "idle", message: null };

/** Cancels the event for everyone, once the host ticks the box to say they mean it. */
export function CancelEventForm({ action, inSeries }: { action: (previous: ManageNotice, formData: FormData) => Promise<ManageNotice>; /** Later dates can be cancelled with it (MED-54). */ inSeries: boolean }) {
  const locale = useLocale();
  const copy = MANAGE_COPY[locale];
  const series = SERIES_COPY[locale].change;
  const [scope, setScope] = useState<SeriesScope>("one");
  const [state, formAction, pending] = useActionState(action, idle);
  const confirmError = fieldErrorOf(state, "confirm");
  return (
    <form action={formAction} className="grid gap-3">
      {inSeries ? <ScopeChoice id="cancel" legend={series.cancelLegend} hints={series.cancelHints} chosen={scope} onChoose={setScope} /> : null}
      <label className="flex items-start gap-3 text-base">
        <input id="cancel-confirm" type="checkbox" name="confirm" value="yes" required {...fieldErrorProps("cancel-confirm", confirmError)} className="mt-1 size-5 accent-clay" />
        {scope === "later" ? series.cancelConfirm : copy.cancelConfirm}
      </label>
      <FieldError of="cancel-confirm" message={confirmError} />
      <ActionButton type="submit" variant="quiet" disabled={pending} className="justify-self-start">
        {pending ? copy.cancelling : copy.cancelButton}
      </ActionButton>
      <ActionToast state={state} />
    </form>
  );
}
