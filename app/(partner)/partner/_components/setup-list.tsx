import Link from "next/link";
import { ChevronRightIcon, TickIcon } from "@/app/(app)/_components/icons";
import { AskSecondStep } from "@/app/(partner)/partner/_components/ask-second-step";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { hideSetupListAction } from "@/app/(partner)/partner/setup-list-actions";
import { getLocale } from "@/lib/i18n/server";
import type { SetupItem } from "@/lib/organizations/setup-rules";
import { loadSetupList } from "@/lib/organizations/setup-service";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { partnerSetupPath, SIGNED_IN_ROUTES } from "@/lib/routes";

function hrefOf(item: SetupItem["item"]): string {
  return item === "second-step" ? SIGNED_IN_ROUTES.setUpSecondStep : partnerSetupPath(item);
}

/** What the owner still has to set up, above the calendar (MED-81). Where there is no such list, the second sign-in step is asked for on its own. */
export async function SetupList() {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  const list = await loadSetupList(workspace);
  if (!list) return <AskSecondStep />;
  const { items, isHidden } = list;
  if (isHidden || items.length === 0) return null;
  const copy = PARTNER_SETUP_COPY[locale].list;
  return (
    <section aria-labelledby="setup-list" className="grid gap-3 rounded-lg border border-rule p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="grid gap-1">
          <h2 id="setup-list" className="text-xl font-semibold">
            {copy.title}
          </h2>
          {items.length > 1 ? <p className="text-base text-muted tabular-nums">{copy.progress(items.filter(({ isDone }) => isDone).length, items.length)}</p> : null}
        </div>
        <TeamButton action={hideSetupListAction} label={copy.hide} name={copy.hideName} />
      </div>
      <ul className="grid lg:grid-cols-2 lg:gap-x-8">
        {items.map(({ item, isDone }) => (
          <li key={item} className="border-t border-rule">
            {isDone ? (
              <span className="flex min-h-11 items-center gap-3 py-2 text-base text-muted">
                <TickIcon className="size-5 shrink-0" />
                {copy.items[item]}
                <span className="sr-only">{copy.done}</span>
              </span>
            ) : (
              <Link href={hrefOf(item)} className="flex min-h-11 items-center gap-3 py-2 text-base font-semibold text-clay underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ink">
                <ChevronRightIcon className="size-5 shrink-0" />
                {copy.items[item]}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
