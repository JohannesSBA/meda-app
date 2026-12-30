"use client";

import { useActionState, useState } from "react";
import type { PayoutFormState } from "@/app/(app)/settings/actions";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { submitInPlace } from "@/components/ui/submit-in-place";
import { ActionToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import type { ChapaBank } from "@/lib/payments/chapa";
import { ACCOUNT_NAME_MAX } from "@/lib/payouts/rules";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { fieldErrorOf } from "@/lib/toasts/queue";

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

  return (
    <form onSubmit={submitInPlace(formAction)} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <label htmlFor="payout-bank" className={LABEL}>
          {copy.bank}
        </label>
        <select
          id="payout-bank"
          name="bankCode"
          required
          value={bankCode}
          onChange={(event) => setBankCode(event.target.value)}
          {...fieldErrorProps("payout-bank", fieldErrorOf(state, "bankCode"))}
          className={FIELD}
        >
          <option value="" disabled>
            {copy.chooseBank}
          </option>
          {banks.map((bank) => (
            <option key={bank.code} value={bank.code}>
              {bank.name}
            </option>
          ))}
        </select>
        <FieldError of="payout-bank" message={fieldErrorOf(state, "bankCode")} />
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
          {...fieldErrorProps("payout-account-name", fieldErrorOf(state, "accountName"))}
          className={FIELD}
        />
        <FieldError of="payout-account-name" message={fieldErrorOf(state, "accountName")} />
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
          {...fieldErrorProps("payout-account-number", fieldErrorOf(state, "accountNumber"), "payout-account-number-hint")}
          className={`${FIELD} tabular-nums`}
        />
        <p id="payout-account-number-hint" className="text-sm text-muted">
          {copy.accountNumberHint}
        </p>
        <FieldError of="payout-account-number" message={fieldErrorOf(state, "accountNumber")} />
      </div>
      <div className="grid gap-2">
        <label htmlFor="payout-password" className={LABEL}>
          {copy.password}
        </label>
        <PasswordInput
          id="payout-password"
          name="password"
          autoComplete="current-password"
          required
          {...fieldErrorProps("payout-password", fieldErrorOf(state, "password"), "payout-password-hint")}
        />
        <p id="payout-password-hint" className="text-sm text-muted">
          {copy.passwordHint}
        </p>
        <FieldError of="payout-password" message={fieldErrorOf(state, "password")} />
      </div>
      <ActionToast state={state} />
      <ActionButton type="submit" variant="quiet" disabled={isPending} className="justify-self-start">
        {isPending ? copy.pending : copy.submit}
      </ActionButton>
    </form>
  );
}
