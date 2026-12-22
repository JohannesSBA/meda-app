import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FlagPreview } from "@/app/(app)/admin/feature-flags/_components/preview";
import { FlagList } from "@/app/(app)/admin/feature-flags/_components/flag-list";
import { loadFlagManagement } from "@/lib/feature-flags/manage";
import { FEATURE_FLAGS_COPY } from "@/lib/feature-flags-copy";
import { isFeatureKey } from "@/lib/feature-flags/rules";
import { getLocale } from "@/lib/i18n/server";
import { formatShortDate, formatTime } from "@/lib/format";
import { ADMIN_ROUTES } from "@/lib/routes";
export async function generateMetadata(): Promise<Metadata> { return { title: FEATURE_FLAGS_COPY[await getLocale()].metaTitle }; }
async function Content() {
  const [data, locale] = await Promise.all([loadFlagManagement(), getLocale()]);
  if (!data) notFound();
  const c = FEATURE_FLAGS_COPY[locale];
  return <main className="mx-auto grid w-full max-w-4xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
    <Link href={ADMIN_ROUTES.home} className="justify-self-start text-base font-semibold text-clay underline underline-offset-4">{c.back}</Link>
    <header className="grid gap-3"><h1 className="font-title text-4xl md:text-5xl">{c.title}</h1><p className="max-w-prose text-base text-muted">{c.intro}</p></header>
    {data.flags.length ? <FlagList flags={data.flags} locale={locale} /> : <p>{c.empty}</p>}
    <FlagPreview locale={locale} />
    <section aria-labelledby="flag-history" className="grid gap-4"><h2 id="flag-history" className="font-title text-2xl">{c.history}</h2>
      {data.history.length ? <ol className="grid gap-4">{data.history.map(entry => <li key={entry.id} className="grid gap-1 border-b border-rule pb-4 text-base">
        <p className="font-semibold">{isFeatureKey(entry.key) ? c.definitions[entry.key].name : entry.key}: {entry.oldEnabled ? c.on : c.off} {c.to} {entry.newEnabled ? c.on : c.off}</p>
        <p className="break-all text-muted">{c.by}: {entry.actorId ?? c.deletedActor}</p>
        <time dateTime={entry.createdAt.toISOString()} className="text-muted">{formatShortDate(entry.createdAt.toISOString(), locale)} · {formatTime(entry.createdAt.toISOString(), locale)}</time>
      </li>)}</ol> : <p className="text-base text-muted">{c.noHistory}</p>}
    </section>
  </main>;
}
export default async function FeatureFlagsPage() {
  const c = FEATURE_FLAGS_COPY[await getLocale()];
  return <Suspense fallback={<p role="status" className="p-8 text-base text-muted">{c.loading}</p>}><Content /></Suspense>;
}
