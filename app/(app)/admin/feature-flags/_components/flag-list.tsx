"use client";
import { useActionState, useEffect } from "react";
import { changeFeatureFlagAction } from "@/app/(app)/admin/feature-flags/actions";
import { ActionToast } from "@/components/ui/toaster";
import { ActionButton } from "@/components/ui/action-button";
import { FLAGS_CHANGED_EVENT } from "@/components/feature-flags/provider";
import { FEATURE_FLAGS_COPY } from "@/lib/feature-flags-copy";
import { isFeatureKey, type FeatureKey } from "@/lib/feature-flags/rules";
import type { Locale } from "@/lib/i18n/locales";
type Flag = { key: string; enabled: boolean; version: number };
function FlagToggle({ flag, feature, locale }: { flag: Flag; feature: FeatureKey; locale: Locale }) {
  const c = FEATURE_FLAGS_COPY[locale];
  const [state, action, pending] = useActionState(changeFeatureFlagAction, null);
  useEffect(() => {
    if (state?.status === "saved" || state?.status === "conflict") window.dispatchEvent(new Event(FLAGS_CHANGED_EVENT));
  }, [state]);
  const definition = c.definitions[feature];
  return (
    <li className="grid gap-4 border-b border-rule py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="grid gap-2">
        <h2 id={`flag-${feature}`} className="font-title text-2xl">{definition.name}</h2>
        <p className="max-w-prose text-base text-muted">{definition.description}</p>
        <p className="text-base font-semibold">{flag.enabled ? c.on : c.off}</p>
      </div>
      <form action={action} aria-labelledby={`flag-${feature}`} className="grid justify-items-start gap-2 sm:justify-items-end">
        <input type="hidden" name="key" value={feature} />
        <input type="hidden" name="enabled" value={String(!flag.enabled)} />
        <input type="hidden" name="version" value={flag.version} />
        <ActionButton type="submit" variant="quiet" disabled={pending} aria-label={`${flag.enabled ? c.disable : c.enable}: ${definition.name}`}>{pending ? c.saving : flag.enabled ? c.disable : c.enable}</ActionButton>
        <ActionToast state={state} read={(result) => result && (result.status === "saved" ? { kind: "success", text: c.saved } : { kind: "error", text: c[result.status] })} />
      </form>
    </li>
  );
}
export function FlagList({ flags, locale }: { flags: Flag[]; locale: Locale }) {
  return <ul>{flags.map(flag => isFeatureKey(flag.key) ? <FlagToggle key={flag.key} flag={flag} feature={flag.key} locale={locale} /> : null)}</ul>;
}
