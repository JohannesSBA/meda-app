import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";

/** An unknown or malformed event id. */
export default async function EventNotFound() {
  const copy = EVENT_PAGE_COPY[await getLocale()].notFound;
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-3 px-4 py-8 md:px-8 md:py-12">
      <h1 className="font-title text-4xl">{copy.title}</h1>
      <p className="max-w-prose text-lg text-muted">{copy.body}</p>
      {(await canUsePublicSide()) ? (
        <Link href={EVENT_SEARCH_PATH} className={actionClassName("primary", "justify-self-start")}>
          {copy.browse}
        </Link>
      ) : null}
    </main>
  );
}
