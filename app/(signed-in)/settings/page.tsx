import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSections } from "@/app/(signed-in)/settings/_components/settings-sections";
import { SETTINGS_COPY as copy } from "@/lib/settings-copy";

export const metadata: Metadata = { title: copy.metaTitle };

function SettingsPlaceholder() {
  return (
    <div role="status" aria-label={copy.loading} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-24 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

/** Account settings, from the account menu's "Settings". */
export default function SettingsPage() {
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
      <Suspense fallback={<SettingsPlaceholder />}>
        <SettingsSections />
      </Suspense>
    </main>
  );
}
