import type { Metadata } from "next";
import { OfflineScreen } from "@/app/offline/_components/offline-screen";
import { Brand } from "@/components/ui/brand";
import { OFFLINE_COPY } from "@/lib/offline-copy";

export const metadata: Metadata = { title: `${OFFLINE_COPY.en.title} · Meda`, robots: { index: false } };

/**
 * What opens when a check-in screen or a ticket can't be loaded (MED-91). The service worker keeps
 * this page and its scripts (public/service-worker.js), so it must stay the same for everyone:
 * everything personal on it comes from the device. Nothing it loads may depend on `import()`,
 * since the worker only finds what the page itself names.
 */
export default function OfflinePage() {
  return (
    <>
      <header className="border-b border-rule">
        <p className="font-title mx-auto flex min-h-16 max-w-7xl items-center px-4 text-[1.75rem] md:px-8 md:text-3xl">
          <Brand />
        </p>
      </header>
      <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-12">
        <OfflineScreen />
      </main>
    </>
  );
}
