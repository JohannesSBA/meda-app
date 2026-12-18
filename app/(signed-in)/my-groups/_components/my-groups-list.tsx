import Link from "next/link";
import { redirect } from "next/navigation";
import { Pager } from "@/components/ui/pager";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { GROUPS_COPY as copy } from "@/lib/groups-copy";
import { listMyGroups } from "@/lib/groups";
import { parsePage } from "@/lib/pagination";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

function hrefFor(page: number): string {
  return page > 1 ? `${SIGNED_IN_ROUTES.myGroups}?page=${page}` : SIGNED_IN_ROUTES.myGroups;
}

/** The signed-in person's groups, a page at a time, each linking to its own page. */
export async function MyGroupsList({ searchParams }: { searchParams: PageProps<"/my-groups">["searchParams"] }) {
  const [params, user] = await Promise.all([searchParams, getSignedInUser()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  const page = await listMyGroups(getDb(), { userId: user.id, page: parsePage(params.page) });

  if (page.items.length === 0 && page.page === 1) {
    return (
      <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold">{copy.empty.title}</h2>
        <p className="text-base text-muted">{copy.empty.body}</p>
      </div>
    );
  }

  return (
    <section aria-label={copy.listLabel}>
      <ul className="divide-y divide-rule border-y border-rule">
        {page.items.map((group) => (
          <li key={group.id}>
            <Link
              href={`${SIGNED_IN_ROUTES.myGroups}/${group.id}`}
              className="grid gap-1 py-4 transition-colors hover:bg-ink/4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:grid-cols-[1fr_auto] md:items-baseline md:gap-6 md:px-2"
            >
              <span className="min-w-0">
                <span className="block text-lg font-semibold leading-snug">{group.name}</span>
                <span className="block text-base text-muted">
                  {[copy.kinds[group.kind].label, group.area, copy.members(group.memberCount)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="text-base font-medium">{copy.roles[group.role]}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Pager page={page} hrefFor={hrefFor} />
    </section>
  );
}
