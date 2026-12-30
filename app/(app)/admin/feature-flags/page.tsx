import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminHeading } from "@/app/(app)/admin/_components/admin-heading";
import { FlagPreview } from "@/app/(app)/admin/feature-flags/_components/preview";
import { FlagList } from "@/app/(app)/admin/feature-flags/_components/flag-list";
import { SectionHeading } from "@/components/ui/section-heading";
import { loadFlagManagement } from "@/lib/feature-flags/manage";
import { FEATURE_FLAGS_COPY } from "@/lib/feature-flags-copy";
import { isFeatureKey } from "@/lib/feature-flags/rules";
import { getLocale } from "@/lib/i18n/server";
import { formatShortDate, formatTime } from "@/lib/format";
export async function generateMetadata(): Promise<Metadata> { return { title: FEATURE_FLAGS_COPY[await getLocale()].metaTitle }; }
async function Content() {
  const [data, locale] = await Promise.all([loadFlagManagement(), getLocale()]);
  if (!data) notFound();
  const c = FEATURE_FLAGS_COPY[locale];
  return <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-6 px-4 py-5 md:px-8 md:py-10">
    <AdminHeading title={c.title} intro={c.intro} />
    {data.flags.length ? <FlagList flags={data.flags} locale={locale} /> : <p>{c.empty}</p>}
    <FlagPreview locale={locale} />
    <section aria-labelledby="flag-history" className="grid gap-1"><SectionHeading id="flag-history" title={c.history} />
      {data.history.length ? <ol className="divide-y divide-rule">{data.history.map(entry => <li key={entry.id} className="grid gap-0.5 py-3 text-base">
        <p className="font-semibold">{isFeatureKey(entry.key) ? c.definitions[entry.key].name : entry.key}: {entry.oldEnabled ? c.on : c.off} {c.to} {entry.newEnabled ? c.on : c.off}</p>
        <p className="text-sm break-all text-muted">{c.by}: {entry.actorId ?? c.deletedActor}</p>
        <time dateTime={entry.createdAt.toISOString()} className="text-sm text-muted">{formatShortDate(entry.createdAt.toISOString(), locale)} · {formatTime(entry.createdAt.toISOString(), locale)}</time>
      </li>)}</ol> : <p className="text-base text-muted">{c.noHistory}</p>}
    </section>
  </main>;
}
export default async function FeatureFlagsPage() {
  const c = FEATURE_FLAGS_COPY[await getLocale()];
  return <Suspense fallback={<p role="status" className="p-8 text-base text-muted">{c.loading}</p>}><Content /></Suspense>;
}
