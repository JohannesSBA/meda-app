"use client";

import { useActionState } from "react";
import type { SpaceFormState } from "@/app/(partner)/partner/settings/space-actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { SPACE_LIMITS } from "@/lib/organizations/space-rules";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

type SpaceNameFormProps = {
  /** Several of these share the page. */
  id: string;
  action: (previous: SpaceFormState, formData: FormData) => Promise<SpaceFormState>;
  /** The name it has now, when renaming one. */
  name?: string;
};

/** Names a pitch or room: a new one, or one already listed. */
export function SpaceNameForm({ id, action, name }: SpaceNameFormProps) {
  const copy = PARTNER_SPACES_COPY[useLocale()];
  const words = name === undefined ? copy.add : copy.rename;
  const hint = name === undefined ? copy.add.hint : null;
  const [state, formAction, isPending] = useActionState(action, null);
  const hasError = state !== null && "error" in state;
  // A problem with the typed name stays beside the field; any other result is a toast (issue #102).
  const fieldError = fieldErrorOf(state, "name");
  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <div className="grid gap-2">
        <label htmlFor={id} className={LABEL}>
          {words.label}
        </label>
        <input id={id} name="name" type="text" autoComplete="off" maxLength={SPACE_LIMITS.nameMax} defaultValue={hasError ? state.name : name} {...fieldErrorProps(id, fieldError, hint ? `${id}-hint` : undefined)} className={FIELD} />
        {hint ? (
          <p id={`${id}-hint`} className="text-sm text-muted">
            {hint}
          </p>
        ) : null}
        <FieldError of={id} message={fieldError} />
      </div>
      <ActionToast state={state} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? words.pending : words.submit}
      </ActionButton>
    </form>
  );
}
