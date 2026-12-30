"use client";

import { useActionState } from "react";
import type { SettingsFormState } from "@/app/(app)/settings/actions";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { fieldErrorOf } from "@/lib/toasts/queue";
import { NAME_MAX_LENGTH } from "@/lib/auth/forms";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type NameFormProps = {
  name: string;
  action: (previous: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;
};

export function NameForm({ name, action }: NameFormProps) {
  const copy = SETTINGS_COPY[useLocale()].name;
  const [state, formAction, isPending] = useActionState(action, null);
  const typedName = state && "values" in state ? state.values?.name : undefined;

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <label htmlFor="settings-name" className={LABEL}>
          {copy.label}
        </label>
        <input
          id="settings-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          maxLength={NAME_MAX_LENGTH}
          defaultValue={typedName ?? name}
          {...fieldErrorProps("settings-name", fieldErrorOf(state, "name"), "settings-name-hint")}
          className={FIELD}
        />
        <p id="settings-name-hint" className="text-sm text-muted">
          {copy.hint}
        </p>
        <FieldError of="settings-name" message={fieldErrorOf(state, "name")} />
      </div>
      <ActionToast state={state} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}
