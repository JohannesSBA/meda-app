import Link from "next/link";
import { notFound } from "next/navigation";
import { unverifyGroupAction, verifyGroupAction } from "@/app/(app)/admin/groups/actions";
import { AdminSearch } from "@/app/(app)/admin/_components/admin-search";
import { ActionButton } from "@/components/ui/action-button";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { Pager } from "@/components/ui/pager";
import { isAdmin } from "@/lib/admin/access";
import { ADMIN_GROUPS_COPY, parseGroupVerifyNotice } from "@/lib/admin-groups-copy";
import { getSignedInUser } from "@/lib/auth/server";
import { formatShortDate } from "@/lib/format";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { findGroupsForAdmin } from "@/lib/groups/service";
import { getLocale } from "@/lib/i18n/server";
import { parsePage } from "@/lib/pagination";
import { ADMIN_ROUTES } from "@/lib/routes";
import { UrlToast } from "@/components/ui/toaster";
import { GROUP_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

function hrefFor(query: string, page: number): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `${ADMIN_ROUTES.groups}?${search}` : ADMIN_ROUTES.groups;
}

/** Every group, unverified first, each unfolding to a button that verifies or un-verifies it. Admins only (issue #79). */
export async function GroupsList({ searchParams }: { searchParams: PageProps<"/admin/groups">["searchParams"] }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  // Signed out gets the same 404 as a non-admin: nothing says an admin page is here.
  if (!user || !(await isAdmin(user.id))) notFound();
  const copy = ADMIN_GROUPS_COPY[locale];
  const groupsCopy = GROUPS_COPY[locale];

  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const notice = parseGroupVerifyNotice(params.notice);
  const page = await findGroupsForAdmin({ query, page: parsePage(params.page) });

  return (
    <section aria-label={copy.listLabel} className="grid gap-5">
      <AdminSearch action={ADMIN_ROUTES.groups} label={copy.search} submit={copy.searchSubmit} query={query} />

      {notice ? <UrlToast kind={GROUP_NOTICE_KINDS[notice]} text={copy.notices[notice]} param="notice" /> : null}

      {page.items.length === 0 ? (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{page.page > 1 ? copy.pastEnd.title(page.page) : query ? copy.empty.search(query) : copy.empty.title}</h2>
          {page.page > 1 ? (
            <Link href={hrefFor(query, 1)} className={LONE_LINK}>
              {copy.pastEnd.firstPage}
            </Link>
          ) : query ? (
            <Link href={ADMIN_ROUTES.groups} className={LONE_LINK}>
              {copy.clear}
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <ul>
            {page.items.map((group) => {
              const verified = group.verifiedAt !== null;
              return (
                <ListRow
                  key={group.id}
                  label={group.name}
                  isOpen={page.items.length === 1}
                  onlyOneOf="groups"
                  title={group.name}
                  detail={[groupsCopy.kinds[group.kind].label, group.area, groupsCopy.members(group.memberCount)].filter(Boolean).join(" · ")}
                  value={verified ? <span className="text-good">{groupsCopy.verified.label}</span> : null}
                  opens={
                    <>
                      <p className="text-base text-muted">
                        {[
                          copy.started(formatShortDate(group.createdAt.toISOString(), locale)),
                          group.verifiedAt ? copy.verifiedOn(formatShortDate(group.verifiedAt.toISOString(), locale)) : copy.notVerified,
                        ].join(" · ")}
                      </p>
                      <form action={verified ? unverifyGroupAction : verifyGroupAction}>
                        <input type="hidden" name="groupId" value={group.id} />
                        {/* The name the admin is looking at: verifying is refused if it changed meanwhile. */}
                        <input type="hidden" name="name" value={group.name} />
                        <input type="hidden" name="q" value={query} />
                        <input type="hidden" name="page" value={String(page.page)} />
                        <ActionButton type="submit" variant={verified ? "quiet" : "primary"} aria-label={verified ? copy.unverifyLabel(group.name) : copy.verifyLabel(group.name)}>
                          {verified ? copy.unverify : copy.verify}
                        </ActionButton>
                      </form>
                    </>
                  }
                />
              );
            })}
          </ul>
          <Pager page={page} hrefFor={(next) => hrefFor(query, next)} locale={locale} />
        </>
      )}
    </section>
  );
}
