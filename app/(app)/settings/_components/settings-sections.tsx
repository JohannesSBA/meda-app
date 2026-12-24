import { FeatureGate } from "@/components/feature-flags/provider";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { acceptHostTermsAction, addPayoutAccountAction, changePasswordAction, deleteAccountAction, signOutDevicesAction, updateNameAction } from "@/app/(app)/settings/actions";
import { HostTermsForm } from "@/app/(app)/settings/_components/host-terms-form";
import { loadHostTermsAcceptedAt } from "@/lib/hosts/service";
import { HOST_TERMS_ANCHOR } from "@/lib/hosts/terms";
import { formatShortDate, formatTime } from "@/lib/format";
import { legalPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { PayoutAccountForm } from "@/app/(app)/settings/_components/payout-account-form";
import { loadPayoutSettings, type PayoutSettings } from "@/lib/payouts/service";
import { bankHoldUntil } from "@/lib/payouts/release";
import { formatFeePercent } from "@/lib/payouts/rules";
import type { Locale } from "@/lib/i18n/locales";
import { DeleteAccountForm } from "@/app/(app)/settings/_components/delete-account-form";
import { NameForm } from "@/app/(app)/settings/_components/name-form";
import { PasswordForm } from "@/app/(app)/settings/_components/password-form";
import { findPasswordOwner } from "@/lib/auth/password-rules";
import { loadSecondStep } from "@/lib/auth/second-step";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { getSignedInSession, SIGN_IN_PATH } from "@/lib/auth/server";
import { DeviceList } from "@/app/(app)/settings/_components/device-list";
import { DEVICES_COPY } from "@/lib/devices/copy";
import { deviceName } from "@/lib/devices/names";
import { loadDevices } from "@/lib/devices/service";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { getLocale } from "@/lib/i18n/server";
import { LanguageChoice } from "@/app/_components/language-switch";

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 border-t border-rule pt-6 md:grid-cols-[14rem_1fr] md:gap-8">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      <div className="grid max-w-xl gap-3">{children}</div>
    </section>
  );
}

function Payouts({ settings, locale }: { settings: PayoutSettings; locale: Locale }) {
  const copy = SETTINGS_COPY[locale].payouts;
  if (!settings.paymentsOn) return <p className="text-base text-muted">{copy.off}</p>;
  const holdUntil = bankHoldUntil(settings.account?.replacedAt ?? null);
  const now = new Date();
  const form = settings.banks ? (
    <FeatureGate feature="chapa_payments" fallback={<p className="text-base text-muted">{copy.off}</p>}><PayoutAccountForm banks={settings.banks} action={addPayoutAccountAction} /></FeatureGate>
  ) : (
    <p role="alert" className="text-base">
      {copy.banksUnavailable}
    </p>
  );
  return (
    <>
      <p className="text-base text-muted">{copy.intro(formatFeePercent(settings.feeBasisPoints))}</p>
      {settings.account ? (
        <>
          <div className="grid gap-0.5">
            <p className="text-lg font-medium">{copy.current(settings.account.bankName, settings.account.accountLast4)}</p>
            <p className="text-base text-muted">{copy.currentName(settings.account.accountName)}</p>
          </div>
          {holdUntil && now < holdUntil ? <p className="text-base">{copy.onHold(`${formatShortDate(holdUntil.toISOString(), locale)}, ${formatTime(holdUntil.toISOString(), locale)}`)}</p> : null}
          <p className="text-base">{settings.account.splitApprovedAt ? copy.approved : copy.held}</p>
          <details className="group grid gap-4">
            <summary className="min-h-11 cursor-pointer content-center text-base font-semibold text-clay">{copy.change}</summary>
            <div className="pt-3">{form}</div>
          </details>
        </>
      ) : (
        <>
          <p className="text-base font-medium">{copy.none}</p>
          {form}
        </>
      )}
    </>
  );
}

const TEXT_LINK =
  "rounded-sm font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Whether the host accepted the host terms (issue #87), with the way to accept them. */
function HostTerms({ acceptedAt, locale }: { acceptedAt: Date | null; locale: Locale }) {
  const copy = SETTINGS_COPY[locale].hostTerms;
  const link = (
    <Link href={`${legalPath("terms")}#${HOST_TERMS_ANCHOR}`} className={TEXT_LINK}>
      {copy.read}
    </Link>
  );
  if (acceptedAt) {
    return (
      <>
        <p className="text-base">{copy.acceptedOn(formatShortDate(acceptedAt.toISOString(), locale))}</p>
        <p className="text-base">{link}</p>
      </>
    );
  }
  return (
    <>
      <p className="text-base text-muted">{copy.intro}</p>
      <p className="text-base">{link}</p>
      <HostTermsForm action={acceptHostTermsAction} />
    </>
  );
}

/** Where the person is signed in (MED-43). An admin viewing as them has no row here: it isn't their device. */
function Devices({ devices, limit, currentId, locale }: Awaited<ReturnType<typeof loadDevices>> & { currentId: string; locale: Locale }) {
  const copy = DEVICES_COPY[locale];
  const rows = devices.map(({ id, device, lastSeenAt }) => {
    const at = lastSeenAt.toISOString();
    const [name, isCurrent] = [deviceName(device, locale), id === currentId];
    const seen = isCurrent ? copy.current : copy.lastUsed(formatShortDate(at, locale), formatTime(at, locale));
    return { id, name, seen, isCurrent, signOutName: copy.signOutOf(name, seen) };
  });
  return (
    <>
      <p className="text-base text-muted">{copy.intro(limit)}</p>
      <DeviceList devices={rows} words={{ signOut: copy.signOut, signOutOthers: copy.signOutOthers, onlyHere: copy.onlyHere }} action={signOutDevicesAction} />
    </>
  );
}

/**
 * Every account setting the signed-in person can change, one section each. The partner workspace
 * (MED-18) puts its own sections `first` and hides getting paid from staff: the owner is paid.
 */
export async function SettingsSections({ first, isPaid = true, deleteNote }: { first?: ReactNode; isPaid?: boolean; deleteNote?: string } = {}) {
  const [session, locale] = await Promise.all([getSignedInSession(), getLocale()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!session) redirect(SIGN_IN_PATH);
  const { user } = session;
  const paid = isPaid ? await Promise.all([loadPayoutSettings(user.id), loadHostTermsAcceptedAt(user.id)]) : null;
  const [passwordOwner, devices, secondStep] = await Promise.all([findPasswordOwner(user.email), loadDevices(user.id), loadSecondStep(user.id)]);
  const copy = SETTINGS_COPY[locale];

  return (
    <div className="grid gap-8">
      {first}
      <Section id="settings-name-title" title={copy.name.title}>
        <NameForm name={user.name} action={updateNameAction} />
      </Section>
      <Section id="settings-email-title" title={copy.email.title}>
        <p className="text-lg font-medium break-all">{user.email}</p>
        <p className="text-base text-muted">{copy.email.body}</p>
      </Section>
      <Section id="settings-password-title" title={copy.password.title}>
        <PasswordForm action={changePasswordAction} minLength={passwordOwner?.minLength} />
      </Section>
      {secondStep.isOn || secondStep.use !== "not-offered" ? (
        <Section id="settings-second-step-title" title={SECOND_STEP_COPY[locale].settings.title}>
          <p className="text-base">{SECOND_STEP_COPY[locale].settings[secondStep.isOn ? "on" : "off"]}</p>
          <p className="text-base">
            <Link href={SIGNED_IN_ROUTES.setUpSecondStep} className={TEXT_LINK}>
              {SECOND_STEP_COPY[locale].settings[secondStep.isOn ? "manage" : "setUp"]}
            </Link>
          </p>
        </Section>
      ) : null}
      <Section id="settings-devices-title" title={DEVICES_COPY[locale].title}>
        <Devices {...devices} currentId={session.id} locale={locale} />
      </Section>
      <Section id="settings-language-title" title={copy.language.title}>
        <LanguageChoice locale={locale} label={copy.language.label} />
        <p className="text-base text-muted">{copy.language.body}</p>
      </Section>
      {paid ? (
        <>
          <Section id="settings-payouts-title" title={copy.payouts.title}>
            <Payouts settings={paid[0]} locale={locale} />
          </Section>
          <Section id="settings-host-terms-title" title={copy.hostTerms.title}>
            <HostTerms acceptedAt={paid[1]} locale={locale} />
          </Section>
        </>
      ) : null}
      <Section id="settings-notifications-title" title={copy.notifications.title}>
        <p className="text-base text-muted">{copy.notifications.body}</p>
      </Section>
      <Section id="settings-delete-title" title={copy.delete.title}>
        <p className="text-base text-muted">{copy.delete.body}</p>
        {deleteNote ? <p className="text-base">{deleteNote}</p> : null}
        <DeleteAccountForm action={deleteAccountAction} />
      </Section>
    </div>
  );
}
