"use client";

import { useActionState } from "react";
import type { SettingsFormState } from "@/app/(app)/settings/actions";
import { FormStatus } from "@/app/(app)/settings/_components/form-status";
import { ActionButton } from "@/components/ui/action-button";

export type DeviceRow = { id: string; name: string; seen: string; isCurrent: boolean; signOutName: string };

type DeviceListProps = {
  devices: DeviceRow[];
  words: { signOut: string; signOutOthers: string; onlyHere: string };
  /** Reads the row's id from `device`, or signs out every other device without one. */
  action: (previous: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;
};

/** Every device the person is signed in on, with a way to sign out each other one, or all of them (MED-43). */
export function DeviceList({ devices, words, action }: DeviceListProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const others = devices.filter(({ isCurrent }) => !isCurrent);
  return (
    <form action={formAction} className="grid gap-3">
      <ul className="divide-y divide-rule border-y border-rule">
        {devices.map(({ id, name, seen, isCurrent, signOutName }) => (
          <li key={id} className="flex min-h-16 items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-lg font-medium break-words">{name}</p>
              <p className="text-base text-muted">{seen}</p>
            </div>
            {isCurrent ? null : (
              <ActionButton type="submit" variant="quiet" name="device" value={id} disabled={isPending} aria-label={signOutName} className="shrink-0">
                {words.signOut}
              </ActionButton>
            )}
          </li>
        ))}
      </ul>
      {others.length === 0 ? <p className="text-base text-muted">{words.onlyHere}</p> : null}
      {others.length > 1 ? (
        <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
          {words.signOutOthers}
        </ActionButton>
      ) : null}
      <FormStatus state={state} />
    </form>
  );
}
