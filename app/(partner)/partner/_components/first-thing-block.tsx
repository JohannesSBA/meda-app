import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { FIRST_THING_COPY } from "@/lib/first-thing-copy";
import type { Locale } from "@/lib/i18n/locales";
import { START_LINKS, type FirstThing } from "@/lib/organizations/first-thing";

/** What a screen will show, and the one thing to start with, before there ever was anything on it (MED-83). */
export function FirstThingBlock({ first: { screen, start, waitsFor }, locale }: { first: FirstThing; locale: Locale }) {
  const copy = FIRST_THING_COPY[locale];
  const { title, body } = copy.screens[screen];
  const because = waitsFor ? copy.waitsFor[waitsFor] : start && start in copy.first ? copy.first[start as keyof typeof copy.first] : null;
  return (
    <section aria-labelledby="first-thing" className="grid max-w-2xl justify-items-start gap-2 rounded-lg border border-rule p-5 md:p-8">
      <h2 id="first-thing" className="text-2xl font-semibold">
        {title}
      </h2>
      <p className="max-w-prose text-lg text-muted">{body}</p>
      {because ? <p className="max-w-prose text-lg">{because}</p> : null}
      {start ? (
        <Link href={START_LINKS[start]} className={actionClassName("primary", "mt-3")}>
          {copy.starts[start]}
        </Link>
      ) : null}
    </section>
  );
}
