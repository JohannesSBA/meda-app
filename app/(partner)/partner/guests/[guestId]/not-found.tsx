import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

/** Someone who never booked with the partner, or doesn't exist: the page doesn't say which. */
export default async function PartnerGuestNotFound() {
  const copy = PARTNER_GUESTS_COPY[await getLocale()].guest;
  return (
    <main className="grid w-full flex-1 content-start gap-3 px-4 py-8 md:px-0 md:py-12">
      <h1 className="font-title text-4xl">{copy.notFound.title}</h1>
      <p className="max-w-prose text-lg text-muted">{copy.notFound.body}</p>
      <Link href={PARTNER_ROUTES.guests} className={actionClassName("primary", "justify-self-start")}>
        {copy.back}
      </Link>
    </main>
  );
}
