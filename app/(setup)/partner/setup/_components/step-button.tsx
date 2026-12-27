"use client";

import { useActionState } from "react";
import type { SetupFormState } from "@/app/(setup)/partner/setup/actions";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { ActionToast } from "@/components/ui/toaster";
import { actionClassName } from "@/components/ui/action-styles";

const LOOKS = {
  primary: actionClassName("primary"),
  quiet: actionClassName("quiet"),
  text: `${TEXT_LINK} min-h-11`,
} as const;

/** Leaves the step without anything to type: goes on, skips it or puts the rest off. */
export function StepButton({ action, label, look }: { action: () => Promise<SetupFormState>; label: string; look: keyof typeof LOOKS }) {
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid">
      <button type="submit" disabled={isPending} className={`${LOOKS[look]} disabled:cursor-wait disabled:opacity-70`}>
        {label}
      </button>
      <ActionToast state={state} />
    </form>
  );
}
