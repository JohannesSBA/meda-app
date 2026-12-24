import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { getLocale } from "@/lib/i18n/server";
import { PERSON_COPY } from "@/lib/person-copy";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PATH } from "@/lib/routes";

/** An unknown person, or one with no public events: the two look the same on purpose. */
export default async function PersonNotFound() {
  const copy = PERSON_COPY[await getLocale()].notFound;
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 content-start gap-3 px-4 py-8 md:px-8 md:py-12">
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
