"use client";

import { useActionState, type ReactNode } from "react";
import type { GroupNotice } from "@/app/(app)/my-groups/[groupId]/actions";
import { ActionButton } from "@/components/ui/action-button";
import type { ActionVariant } from "@/components/ui/action-styles";

type NoticeFormProps = {
  action: (previous: GroupNotice, formData: FormData) => Promise<GroupNotice>;
  submit: string;
  pending?: string;
  /** The button's accessible name, when its visible words alone are ambiguous ("Remove" in a list). */
  submitLabel?: string;
  variant?: ActionVariant;
  className?: string;
  children?: ReactNode;
};

/** A group-page form with one submit button that shows the action's confirmation or refusal under it. */
export function NoticeForm({ action, submit, pending, submitLabel, variant = "primary", className, children }: NoticeFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  return (
    <form action={formAction} className={["grid gap-3", className].filter(Boolean).join(" ")}>
      {children}
      <ActionButton type="submit" variant={variant} disabled={isPending} aria-label={submitLabel} className="justify-self-start">
        {isPending && pending ? pending : submit}
      </ActionButton>
      {state ? (
        <p role={state.tone === "error" ? "alert" : "status"} className={state.tone === "error" ? "text-base font-medium text-clay" : "text-base text-muted"}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
