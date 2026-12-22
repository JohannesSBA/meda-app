"use client";
import { useState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { FeatureGate } from "@/components/feature-flags/provider";
import { FEATURE_FLAGS_COPY } from "@/lib/feature-flags-copy";
import type { Locale } from "@/lib/i18n/locales";
export function FlagPreview({ locale }: { locale: Locale }) {
  const c = FEATURE_FLAGS_COPY[locale];
  const [result, setResult] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  async function check() {
    setPending(true);
    try { setResult((await fetch("/api/feature-flags/preview", { cache: "no-store" })).ok); }
    catch { setResult(false); }
    finally { setPending(false); }
  }
  return <FeatureGate feature="feature_flags_demo"><section className="grid justify-items-start gap-3 border-b border-rule pb-6">
    <p className="text-base">{c.demoVisible}</p>
    <ActionButton variant="quiet" onClick={check} disabled={pending}>{c.demoAction}</ActionButton>
    {result !== null ? <p role={result ? "status" : "alert"}>{result ? c.demoSuccess : c.demoDisabled}</p> : null}
  </section></FeatureGate>;
}
