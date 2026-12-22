import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

/** An event the partner doesn't run, or that doesn't exist: the page doesn't say which. */
export default async function PartnerEventNotFound() {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()].event;
  return (
    <main className="grid w-full flex-1 content-start gap-3 px-4 py-8 md:px-0 md:py-12">
      <h1 className="font-title text-4xl">{copy.notFound.title}</h1>
      <p className="max-w-prose text-lg text-muted">{copy.notFound.body}</p>
      <Link href={PARTNER_ROUTES.events} className={actionClassName("primary", "justify-self-start")}>
        {copy.back}
      </Link>
    </main>
  );
}
