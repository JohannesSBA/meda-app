"use client";

import { useActionState } from "react";
import { ActionToast } from "@/components/ui/toaster";
import { ActionButton } from "@/components/ui/action-button";

/** One change to the staff or the pitches without anything to type, such as removing someone or retiring a pitch. */
export function TeamButton({ action, label, name }: { action: () => Promise<{ notice: string } | { error: string } | null>; label: string; /** Says who it is about, for screen readers. */ name?: string }) {
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-2">
      <ActionButton type="submit" variant="quiet" disabled={isPending} aria-label={name} className="justify-self-start">
        {label}
      </ActionButton>
      <ActionToast state={state} />
    </form>
  );
}
