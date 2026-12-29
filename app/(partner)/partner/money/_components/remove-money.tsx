"use client";

import { useActionState } from "react";
import type { RemoveMoneyState } from "@/app/(partner)/partner/money/actions";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { MONEY_COPY } from "@/lib/money-copy";

/** Takes an expense or income out of the totals. It sits in the opened row, so nothing goes at the first press. `label` says which one, for screen readers. */
export function RemoveMoney({ label, action }: { label: string; action: () => Promise<RemoveMoneyState> }) {
  const copy = MONEY_COPY[useLocale()].list;
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid justify-items-start gap-3">
      <p className="text-base">{copy.removeWarning}</p>
      <ActionButton type="submit" variant="quiet" disabled={isPending} aria-label={label}>
        {isPending ? copy.removing : copy.remove}
      </ActionButton>
      <ActionToast state={state} />
    </form>
  );
}
