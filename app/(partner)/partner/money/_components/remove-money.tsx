"use client";

import { useActionState } from "react";
import type { RemoveMoneyState } from "@/app/(partner)/partner/money/actions";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { MONEY_COPY } from "@/lib/money-copy";

/** Takes an expense or income out of the totals. `label` says which one, for screen readers. */
export function RemoveMoney({ label, action }: { label: string; action: () => Promise<RemoveMoneyState> }) {
  const copy = MONEY_COPY[useLocale()].list;
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid justify-items-end gap-1">
      <button type="submit" disabled={isPending} aria-label={label} className="min-h-11 rounded-md px-2 text-base font-semibold text-clay hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-60">
        {isPending ? copy.removing : copy.remove}
      </button>
      <ActionToast state={state} />
    </form>
  );
}
