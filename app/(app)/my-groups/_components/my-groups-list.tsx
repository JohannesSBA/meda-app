import Link from "next/link";
import { GroupLine } from "@/app/(app)/_components/group-line";
import { GuestsIcon } from "@/app/(app)/_components/icons";
import { createGroupAction } from "@/app/(app)/my-groups/actions";
import { NewGroupForm } from "@/app/(app)/my-groups/_components/new-group-form";
import { actionClassName } from "@/components/ui/action-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { MenuSection } from "@/components/ui/menu-section";
import { redirect } from "next/navigation";
import { Pager } from "@/components/ui/pager";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { listMyGroups } from "@/lib/groups/queries";
import { parsePage } from "@/lib/pagination";
import { SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import { loadCovers } from "@/lib/pictures/service";

function hrefFor(page: number): string {
  return page > 1 ? `${SIGNED_IN_ROUTES.myGroups}?page=${page}` : SIGNED_IN_ROUTES.myGroups;
}

/** The list query, with any database failure reported along with whose list and which page. */
const findMyGroups = withErrorReporting(
  (_db: Parameters<typeof listMyGroups>[0], { userId, page }: Parameters<typeof listMyGroups>[1]) => ({
    operation: "groups.list",
    userId,
    details: { page },
  }),
  listMyGroups,
);

/** The signed-in person's groups, a page at a time, and the way to start one: open when there are none yet. */
export async function MyGroupsList({ searchParams }: { searchParams: PageProps<"/my-groups">["searchParams"] }) {
  const locale = await getLocale();
  const copy = GROUPS_COPY[locale];
  const [params, user] = await Promise.all([searchParams, getSignedInUser()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  const page = await findMyGroups(getDb(), { userId: user.id, page: parsePage(params.page) });

  if (page.items.length === 0 && page.page > 1) {
    return (
      <EmptyState Icon={GuestsIcon} title={copy.pastEnd.title(page.page)} body={copy.pastEnd.body}>
        <Link href={hrefFor(1)} className={actionClassName("quiet")}>
          {copy.pastEnd.firstPage}
        </Link>
      </EmptyState>
    );
  }

  const isEmpty = page.items.length === 0;
  const covers = await loadCovers({ kind: "group", ids: page.items.map((group) => group.id) });
  return (
    <>
      {isEmpty ? (
        <EmptyState Icon={GuestsIcon} title={copy.empty.title} body={copy.empty.body} />
      ) : (
        <section aria-label={copy.listLabel}>
          <ul className="grid gap-1">
            {page.items.map((group) => (
              <GroupLine key={group.id} group={group} cover={covers.get(group.id) ?? null} locale={locale} />
            ))}
          </ul>
          <Pager page={page} hrefFor={hrefFor} locale={locale} />
        </section>
      )}
      <MenuSection id="start-group" title={copy.form.title} state={copy.form.state} isOpen={isEmpty}>
        <NewGroupForm action={createGroupAction} />
      </MenuSection>
    </>
  );
}
