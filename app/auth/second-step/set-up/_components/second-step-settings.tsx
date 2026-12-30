"use client";

import { useActionState, useState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { confirmSecondStepAction, renewBackupCodesAction, startSecondStepAction, turnOffSecondStepAction, type ConfirmState, type TurnOffState } from "@/app/auth/second-step/set-up/actions";
import { ActionButton } from "@/components/ui/action-button";
import { PasswordInput } from "@/components/ui/password-input";
import { ActionLink } from "@/components/ui/action-link";
import { CopyLink } from "@/components/ui/copy-link";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { TEXT_LINK } from "@/components/ui/link-styles";
import { ActionToast } from "@/components/ui/toaster";
import type { NewSecondStep } from "@/lib/auth/second-step";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { fieldErrorOf, toastFromState } from "@/lib/toasts/queue";

type Props = {
  isOn: boolean;
  canTurnOff: boolean;
  /** Where to go once the backup codes are saved. */
  doneHref: string;
};

const useCopy = () => SECOND_STEP_COPY[useLocale()].setUp;

/** `state` is the action's last answer: a missing password shows beside the field. Whoever shows the form shows the rest as a toast. */
function PasswordForm({ id, action, state, isPending, submit }: { id: string; action: (formData: FormData) => void; state: unknown; isPending: boolean; submit: string }) {
  const copy = useCopy();
  const error = fieldErrorOf(state, "password");
  return (
    <form action={action} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <label htmlFor={id} className={LABEL}>
          {copy.password}
        </label>
        <PasswordInput id={id} name="password" autoComplete="current-password" required {...fieldErrorProps(id, error)} />
        <FieldError of={id} message={error} />
      </div>
      <ActionButton type="submit" disabled={isPending} className="w-full">
        {isPending ? copy.pending : submit}
      </ActionButton>
    </form>
  );
}

/** The only time the backup codes are shown. */
function BackupCodes({ codes, doneHref }: { codes: string[]; doneHref: string }) {
  const copy = useCopy();
  const [copied, setCopied] = useState(false);

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setCopied(true);
    } catch {
      // Clipboard refused: the codes are on screen to write down.
    }
  }

  return (
    <section aria-labelledby="backup-codes-title" className="grid gap-4">
      <div className="grid gap-1">
        <h2 id="backup-codes-title" className="text-xl font-semibold">
          {copy.codesTitle}
        </h2>
        <p className="text-base text-muted">{copy.codesBody}</p>
      </div>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-2 border-y border-rule py-4 font-mono text-lg">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <ActionButton variant="quiet" onClick={copyCodes} aria-live="polite">
        {copied ? copy.copiedCodes : copy.copyCodes}
      </ActionButton>
      <ActionLink href={doneHref}>{copy.done}</ActionLink>
    </section>
  );
}

function AddToApp({ started, action, state, isPending }: { started: NewSecondStep; action: (formData: FormData) => void; state: ConfirmState; isPending: boolean }) {
  const copy = useCopy();
  const error = fieldErrorOf(state, "code");
  return (
    <section aria-labelledby="add-to-app-title" className="grid gap-5">
      <div className="grid gap-1">
        <h2 id="add-to-app-title" className="text-xl font-semibold">
          {copy.scanTitle}
        </h2>
        <p className="text-base text-muted">{copy.scan}</p>
      </div>
      <div
        role="img"
        aria-label={copy.qrLabel}
        className="mx-auto w-full max-w-56 rounded-lg bg-white p-2 ring-1 ring-rule [&>svg]:h-auto [&>svg]:w-full"
        // The SVG comes from the qrcode library, which draws the link as squares: none of its text ends up in the page.
        dangerouslySetInnerHTML={{ __html: started.qrSvg }}
      />
      <a href={started.appLink} className={`${TEXT_LINK} justify-self-center md:hidden`}>
        {copy.open}
      </a>
      <CopyLink id="second-step-key" url={started.key} words={copy.key} />
      <form action={action} className="grid gap-4" noValidate>
        <div className="grid gap-2">
          <label htmlFor="code" className={LABEL}>
            {copy.code}
          </label>
          <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required {...fieldErrorProps("code", error)} className={`${FIELD} font-medium tracking-[0.3em] tabular-nums`} />
          <FieldError of="code" message={error} />
        </div>
        <ActionToast state={state} />
        <ActionButton type="submit" disabled={isPending} className="w-full">
          {isPending ? copy.confirming : copy.confirm}
        </ActionButton>
      </form>
    </section>
  );
}

/** Setting up: the password, then the app, then the backup codes. */
function SetUp({ isOn, doneHref, children }: { isOn: boolean; doneHref: string; children: React.ReactNode }) {
  const copy = useCopy();
  const [start, startAction, isStarting] = useActionState(startSecondStepAction, null);
  const [confirm, confirmAction, isConfirming] = useActionState(confirmSecondStepAction, null);
  const started = start && "started" in start ? start.started : null;

  if (started && confirm && "confirmed" in confirm) return <BackupCodes codes={started.backupCodes} doneHref={doneHref} />;
  if (isOn) return children;
  if (started) return <AddToApp started={started} action={confirmAction} state={confirm} isPending={isConfirming} />;
  return (
    <>
      <ActionToast state={start} />
      <PasswordForm id="start-password" action={startAction} state={start} isPending={isStarting} submit={copy.start} />
    </>
  );
}

const SUMMARY = "min-h-11 cursor-pointer content-center text-base font-semibold";

/** Once it's on: new backup codes, and turning it off. */
function Manage({ canTurnOff, turnOffAction, turnOffState, isTurningOff, doneHref }: { canTurnOff: boolean; turnOffAction: (formData: FormData) => void; turnOffState: TurnOffState; isTurningOff: boolean; doneHref: string }) {
  const copy = useCopy();
  const [renewed, renewAction, isRenewing] = useActionState(renewBackupCodesAction, null);
  if (renewed && "backupCodes" in renewed) return <BackupCodes codes={renewed.backupCodes} doneHref={doneHref} />;
  return (
    <div className="grid gap-4">
      <ActionToast state={renewed} />
      <p className="text-lg">{copy.on}</p>
      <div className="divide-y divide-rule border-y border-rule">
        <details className="py-2">
          <summary className={SUMMARY}>{copy.newCodes}</summary>
          <div className="grid gap-4 py-3">
            <p className="text-base text-muted">{copy.newCodesBody}</p>
            <PasswordForm id="renew-password" action={renewAction} state={renewed} isPending={isRenewing} submit={copy.newCodesSubmit} />
          </div>
        </details>
        {canTurnOff ? (
          <details className="py-2">
            <summary className={SUMMARY}>{copy.turnOff}</summary>
            <div className="grid gap-4 py-3">
              <p className="text-base text-muted">{copy.turnOffBody}</p>
              <PasswordForm id="turn-off-password" action={turnOffAction} state={turnOffState} isPending={isTurningOff} submit={copy.turnOffSubmit} />
            </div>
          </details>
        ) : null}
      </div>
      {canTurnOff ? null : <p className="text-base text-muted">{copy.adminKeeps}</p>}
    </div>
  );
}

/** Everything about the person's second step (MED-44): turning it on, its backup codes, turning it off. */
export function SecondStepSettings({ isOn, canTurnOff, doneHref }: Props) {
  const copy = useCopy();
  const [turnOff, turnOffAction, isTurningOff] = useActionState(turnOffSecondStepAction, null);
  return (
    <>
      {/* Here rather than beside the form, which goes away once the second step is off. */}
      <ActionToast state={turnOff} read={(result) => (result && "off" in result ? { kind: "success", text: copy.turnedOff } : toastFromState(result))} />
      <SetUp isOn={isOn} doneHref={doneHref}>
        <Manage canTurnOff={canTurnOff} turnOffAction={turnOffAction} turnOffState={turnOff} isTurningOff={isTurningOff} doneHref={doneHref} />
      </SetUp>
    </>
  );
}
