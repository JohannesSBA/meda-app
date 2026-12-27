import type { Metadata } from "next";
import { Suspense } from "react";
import { SecurityReportView } from "@/app/(app)/admin/security/_components/security-report";
import { getLocale } from "@/lib/i18n/server";
import { SECURITY_LOG_COPY } from "@/lib/security-log/copy";

export async function generateMetadata(): Promise<Metadata> {
  return { title: SECURITY_LOG_COPY[await getLocale()].metaTitle };
}

/** How often limits refused someone, and changes to accounts (MED-47). Everyone but admins gets a 404 from SecurityReportView. */
export default async function AdminSecurityPage() {
  const copy = SECURITY_LOG_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="max-w-prose text-base text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<div role="status" aria-label={copy.loading} className="h-48 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />}>
        <SecurityReportView />
      </Suspense>
    </main>
  );
}
