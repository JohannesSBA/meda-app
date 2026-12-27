"use client";

import { useActionState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { fieldErrorOf } from "@/lib/toasts/queue";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { ActionToast } from "@/components/ui/toaster";
import { GROUP_AREA_MAX_LENGTH, GROUP_KINDS, GROUP_NAME_MAX_LENGTH } from "@/lib/groups/rules";
import { GROUPS_COPY } from "@/lib/groups-copy";
import type { NewGroupFormState } from "@/lib/groups/rules";
import { useLocale } from "@/lib/i18n/locale-context";

type NewGroupFormProps = {
  action: (previous: NewGroupFormState, formData: FormData) => Promise<NewGroupFormState>;
};

/** "Start a group": a name, what kind of group it is, and where it usually meets. */
export function NewGroupForm({ action }: NewGroupFormProps) {
  const groups = GROUPS_COPY[useLocale()];
  const copy = groups.form;
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <label htmlFor="group-name" className={LABEL}>
          {copy.name}
        </label>
        <input
          id="group-name"
          name="name"
          type="text"
          required
          maxLength={GROUP_NAME_MAX_LENGTH}
          placeholder={copy.namePlaceholder}
          defaultValue={state?.values.name}
          {...fieldErrorProps("group-name", fieldErrorOf(state, "name"))}
          className={FIELD}
        />
        <FieldError of="group-name" message={fieldErrorOf(state, "name")} />
      </div>

      <fieldset className="grid gap-2" {...fieldErrorProps("group-kind", fieldErrorOf(state, "kind"))}>
        <legend className={`${LABEL} mb-2`}>{copy.kind}</legend>
        <div className="grid gap-2 md:grid-cols-3">
          {GROUP_KINDS.map((kind) => (
            <label
              key={kind}
              className="grid cursor-pointer grid-cols-[auto_1fr] gap-x-3 rounded-lg border border-rule p-3 has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
            >
              <input
                type="radio"
                name="kind"
                value={kind}
                required
                defaultChecked={state?.values.kind === kind}
                className="mt-1 size-4 accent-clay focus-visible:outline-none"
              />
              <span className="font-medium">{groups.kinds[kind].label}</span>
              <span className="col-start-2 text-sm text-muted">{groups.kinds[kind].hint}</span>
            </label>
          ))}
        </div>
        <FieldError of="group-kind" message={fieldErrorOf(state, "kind")} />
      </fieldset>

      <div className="grid gap-2">
        <label htmlFor="group-area" className={LABEL}>
          {copy.area}
        </label>
        <input
          id="group-area"
          name="area"
          type="text"
          maxLength={GROUP_AREA_MAX_LENGTH}
          placeholder={copy.areaPlaceholder}
          defaultValue={state?.values.area}
          {...fieldErrorProps("group-area", fieldErrorOf(state, "area"))}
          className={FIELD}
        />
        <FieldError of="group-area" message={fieldErrorOf(state, "area")} />
      </div>

      <ActionToast state={state} />

      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.submitting : copy.submit}
      </ActionButton>
    </form>
  );
}
