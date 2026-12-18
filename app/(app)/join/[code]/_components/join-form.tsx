"use client";

import { useActionState } from "react";
import type { JoinState } from "@/app/(app)/join/[code]/actions";
import { ActionButton } from "@/components/ui/action-button";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { useLocale } from "@/lib/i18n/locale-context";

/** One button: join. A POST, so a link preview or prefetch can never join anyone. */
export function JoinForm({ action }: { action: (previous: JoinState, formData: FormData) => Promise<JoinState> }) {
  const copy = GROUPS_COPY[useLocale()].join;
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3">
      <ActionButton type="submit" disabled={pending} className="justify-self-start">
        {pending ? copy.submitting : copy.submit}
      </ActionButton>
      {state ? (
        <p role="alert" className="text-base font-medium text-clay">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
