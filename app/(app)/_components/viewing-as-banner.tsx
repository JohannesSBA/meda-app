import { stopViewingAsAction } from "@/app/(app)/_actions/viewing-as";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { getSignedInSession } from "@/lib/auth/server";
import { getLocale } from "@/lib/i18n/server";

/**
 * A band above the header on every in-app screen while a Meda admin is viewing Meda as this
 * person (issue #80, part 2): whose account it is, what is off, and a button to stop.
 * Renders nothing otherwise. Reads the session, so it sits inside <Suspense>.
 */
export async function ViewingAsBanner() {
  const session = await getSignedInSession();
  if (!session?.impersonatedBy) return null;
  const copy = ADMIN_COPY[await getLocale()].viewing;
  return (
    <section aria-label={copy.label} className="bg-ink text-paper">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 md:px-8">
        <div className="grid min-w-0 gap-0.5">
          <p className="text-base font-semibold break-words">{copy.text(session.user.name)}</p>
          <p className="text-sm text-paper/80">{copy.limits}</p>
        </div>
        <form action={stopViewingAsAction}>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-lg bg-paper px-4 text-base font-semibold text-ink hover:bg-paper/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
          >
            {copy.stop}
          </button>
        </form>
      </div>
    </section>
  );
}
