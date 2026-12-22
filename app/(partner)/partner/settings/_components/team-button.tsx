"use client";

import { useActionState } from "react";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { ActionButton } from "@/components/ui/action-button";

/** One change to the staff: withdraw an invite, or remove someone. The row goes once it's done. */
export function TeamButton({ action, label, name }: { action: () => Promise<TeamFormState>; label: string; /** Says who it is about, for screen readers. */ name?: string }) {
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-2">
      <ActionButton type="submit" variant="quiet" disabled={isPending} aria-label={name} className="justify-self-start">
        {label}
      </ActionButton>
      <FormStatus state={state} />
    </form>
  );
}
