"use client";

import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { actionClassName } from "@/components/ui/action-styles";
import { FeatureGate } from "@/components/feature-flags/provider";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { PUBLIC_ROUTES } from "@/lib/routes";
import { useLocale } from "@/lib/i18n/locale-context";

/** Loading the dashboard failed (the database was unreachable, say). The error was already reported. */
export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const copy = DASHBOARD_COPY[useLocale()].error;
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-4 px-4 py-10 md:px-8 md:py-16">
      <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
      <p className="max-w-prose text-lg text-muted">{copy.body}</p>
      <div className="flex flex-wrap gap-3">
        <ActionButton onClick={reset}>{copy.retry}</ActionButton>
        <FeatureGate feature="public_marketplace">
          <Link href={PUBLIC_ROUTES.eventSearch} className={actionClassName("quiet")}>
            {copy.findEvents}
          </Link>
        </FeatureGate>
      </div>
    </main>
  );
}
