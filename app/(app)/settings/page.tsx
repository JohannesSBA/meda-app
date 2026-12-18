import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSections } from "@/app/(app)/settings/_components/settings-sections";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: SETTINGS_COPY[await getLocale()].metaTitle };
}

function SettingsPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-24 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Account settings, from the account menu's "Settings". */
export default async function SettingsPage() {
  const copy = SETTINGS_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
      <Suspense fallback={<SettingsPlaceholder label={copy.loading} />}>
        <SettingsSections />
      </Suspense>
    </main>
  );
}
