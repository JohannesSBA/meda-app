import Link from "next/link";
import { ChevronDownIcon, ChevronRightIcon, TickIcon } from "@/app/(app)/_components/icons";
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

/** What the owner still has to set up, on the calendar as one line that opens (MED-81). Where there is no such list, the second sign-in step is asked for on its own. */
export async function SetupList() {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  const list = await loadSetupList(workspace);
  if (!list) return <AskSecondStep />;
  const { items, isHidden } = list;
  if (isHidden || items.length === 0) return null;
  const copy = PARTNER_SETUP_COPY[locale].list;
  const open = items.filter(({ isDone }) => !isDone);
  return (
    <section aria-label={copy.title}>
      <details className="group rounded-2xl bg-ink/6">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 rounded-2xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="text-base font-semibold">{copy.left(open.length)}</span>
            {open[0] ? <span className="text-base break-words text-muted group-open:hidden">{copy.items[open[0].item]}</span> : null}
          </span>
          <ChevronDownIcon className="size-5 shrink-0 text-muted group-open:rotate-180" />
        </summary>
        <div className="grid justify-items-start gap-2 px-4 pb-4">
          <ul className="grid w-full">
            {items.map(({ item, isDone }) => (
              <li key={item} className="border-t border-rule">
                {isDone ? (
                  <span className="flex min-h-11 items-center gap-3 py-2 text-base text-muted">
                    <TickIcon className="size-5 shrink-0" />
                    {copy.items[item]}
                    <span className="sr-only">{copy.done}</span>
                  </span>
                ) : (
                  <Link href={hrefOf(item)} className="flex min-h-11 items-center gap-3 py-2 text-base font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ink">
                    <ChevronRightIcon className="size-5 shrink-0" />
                    {copy.items[item]}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <TeamButton action={hideSetupListAction} label={copy.hide} name={copy.hideName} />
        </div>
      </details>
    </section>
  );
}
