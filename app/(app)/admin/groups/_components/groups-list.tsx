import Link from "next/link";
import { notFound } from "next/navigation";
import { unverifyGroupAction, verifyGroupAction } from "@/app/(app)/admin/groups/actions";
import { VerifiedBadge } from "@/app/(app)/_components/verified-badge";
import { ActionButton } from "@/components/ui/action-button";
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

const LINK =
  "justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function hrefFor(query: string, page: number): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `${ADMIN_ROUTES.groups}?${search}` : ADMIN_ROUTES.groups;
}

/** Every group, unverified first, with a button to verify or un-verify each. Admins only (issue #79). */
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
      <form role="search" action={ADMIN_ROUTES.groups} className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 flex-1 basis-64 gap-1 text-base font-medium">
          {copy.search}
          <input
            type="search"
            name="q"
            defaultValue={query}
            maxLength={100}
            className="min-h-12 rounded-lg border border-rule bg-paper px-4 text-base font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </label>
        <ActionButton type="submit" variant="quiet">
          {copy.searchSubmit}
        </ActionButton>
      </form>

      {notice ? <UrlToast kind={GROUP_NOTICE_KINDS[notice]} text={copy.notices[notice]} param="notice" /> : null}

      {page.items.length === 0 ? (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{page.page > 1 ? copy.pastEnd.title(page.page) : query ? copy.empty.search(query) : copy.empty.title}</h2>
          {page.page > 1 ? (
            <Link href={hrefFor(query, 1)} className={LINK}>
              {copy.pastEnd.firstPage}
            </Link>
          ) : query ? (
            <Link href={ADMIN_ROUTES.groups} className={LINK}>
              {copy.clear}
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-rule border-y border-rule">
            {page.items.map((group) => {
              const verified = group.verifiedAt !== null;
              return (
                <li key={group.id}>
                  <article aria-label={group.name} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center md:px-2">
                    <div className="grid min-w-0 gap-1">
                      <p className="text-lg font-semibold break-words">
                        {group.name} {verified ? <VerifiedBadge variant="inline" {...groupsCopy.verified} /> : null}
                      </p>
                      <p className="text-base text-muted">
                        {[
                          groupsCopy.kinds[group.kind].label,
                          group.area,
                          groupsCopy.members(group.memberCount),
                          copy.started(formatShortDate(group.createdAt.toISOString(), locale)),
                          verified ? copy.verifiedOn(formatShortDate(group.verifiedAt!.toISOString(), locale)) : copy.notVerified,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <form action={verified ? unverifyGroupAction : verifyGroupAction}>
                      <input type="hidden" name="groupId" value={group.id} />
                      {/* The name the admin is looking at: verifying is refused if it changed meanwhile. */}
                      <input type="hidden" name="name" value={group.name} />
                      <input type="hidden" name="q" value={query} />
                      <input type="hidden" name="page" value={String(page.page)} />
                      <ActionButton
                        type="submit"
                        variant={verified ? "quiet" : "primary"}
                        aria-label={verified ? copy.unverifyLabel(group.name) : copy.verifyLabel(group.name)}
                      >
                        {verified ? copy.unverify : copy.verify}
                      </ActionButton>
                    </form>
                  </article>
                </li>
              );
            })}
          </ul>
          <Pager page={page} hrefFor={(next) => hrefFor(query, next)} locale={locale} />
        </>
      )}
    </section>
  );
}
