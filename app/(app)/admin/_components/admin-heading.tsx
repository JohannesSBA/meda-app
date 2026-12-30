import { BackLink } from "@/components/ui/back-link";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { getLocale } from "@/lib/i18n/server";
import { ADMIN_ROUTES } from "@/lib/routes";

/** The top of every admin page but the first: the way back, its name, and one line on what to do there. */
export async function AdminHeading({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="grid gap-2">
      <BackLink href={ADMIN_ROUTES.home}>{ADMIN_COPY[await getLocale()].title}</BackLink>
      <h1 className="font-title text-4xl md:text-5xl">{title}</h1>
      <p className="max-w-prose text-base text-muted">{intro}</p>
    </div>
  );
}
