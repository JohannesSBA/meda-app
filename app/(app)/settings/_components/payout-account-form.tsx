"use client";

import { startTransition, useActionState, useState } from "react";
import type { PayoutFormState } from "@/app/(app)/settings/actions";
import { ERROR_BOX, FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import type { ChapaBank } from "@/lib/payments/chapa";
import { ACCOUNT_NAME_MAX } from "@/lib/payouts/rules";
import { SETTINGS_COPY } from "@/lib/settings-copy";

type PayoutAccountFormProps = {
  banks: ChapaBank[];
  action: (previous: PayoutFormState, formData: FormData) => Promise<PayoutFormState>;
};

/** The host's bank account for their share of paid events (issue #59). */
export function PayoutAccountForm({ banks, action }: PayoutAccountFormProps) {
  const copy = SETTINGS_COPY[useLocale()].payouts;
  const [state, formAction, isPending] = useActionState(action, null);
  const [bankCode, setBankCode] = useState("");
  const [accountName, setAccountName] = useState("");

  // Submitted by hand rather than through `action`, because React resets a form after its action
  // runs, and a reset puts a controlled <select> back on its first option without telling React.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <label htmlFor="payout-bank" className={LABEL}>
          {copy.bank}
        </label>
        <select id="payout-bank" name="bankCode" required value={bankCode} onChange={(event) => setBankCode(event.target.value)} className={FIELD}>
          <option value="" disabled>
            {copy.chooseBank}
          </option>
          {banks.map((bank) => (
            <option key={bank.code} value={bank.code}>
              {bank.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-2">
        <label htmlFor="payout-account-name" className={LABEL}>
          {copy.accountName}
        </label>
        <input
          id="payout-account-name"
          name="accountName"
          type="text"
          autoComplete="name"
          required
          maxLength={ACCOUNT_NAME_MAX}
          value={accountName}
          onChange={(event) => setAccountName(event.target.value)}
          className={FIELD}
        />
      </div>
      <div className="grid gap-2">
        <label htmlFor="payout-account-number" className={LABEL}>
          {copy.accountNumber}
        </label>
        <input
          id="payout-account-number"
          name="accountNumber"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required
          maxLength={30}
          aria-describedby="payout-account-number-hint"
          className={`${FIELD} tabular-nums`}
        />
        <p id="payout-account-number-hint" className="text-sm text-muted">
          {copy.accountNumberHint}
        </p>
      </div>
      <div className="grid gap-2">
        <label htmlFor="payout-password" className={LABEL}>
          {copy.password}
        </label>
        <input id="payout-password" name="password" type="password" autoComplete="current-password" required aria-describedby="payout-password-hint" className={FIELD} />
        <p id="payout-password-hint" className="text-sm text-muted">
          {copy.passwordHint}
        </p>
      </div>
      {state && "error" in state ? (
        <p role="alert" className={ERROR_BOX}>
          {state.error}
        </p>
      ) : (
        <p aria-live="polite" className="text-base empty:hidden">
          {state?.notice}
        </p>
      )}
      <ActionButton type="submit" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}
