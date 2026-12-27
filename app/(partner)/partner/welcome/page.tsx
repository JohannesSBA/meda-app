import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon } from "@/app/(app)/_components/icons";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { actionClassName } from "@/components/ui/action-styles";
import { getLocale } from "@/lib/i18n/server";
import { loadStaffWelcome } from "@/lib/organizations/setup-service";
import { STAFF_TASK_LINKS } from "@/lib/organizations/staff-welcome";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";
import { STAFF_WELCOME_COPY } from "@/lib/staff-welcome-copy";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(STAFF_WELCOME_COPY[locale].settings.title), robots: { index: false } };
}

/** Where someone on the staff lands after accepting their invite (MED-82): their role, and the few things they'll do most. Settings leads back here. */
export default async function StaffWelcomePage() {
  const [{ organizationName, role, tasks, missing, opens }, locale] = await Promise.all([loadStaffWelcome(), getLocale()]);
  const copy = STAFF_WELCOME_COPY[locale];
  return (
    <Screen title={copy.title(organizationName)} intro={copy.roles[role]} loading={PARTNER_WORKSPACE_COPY[locale].loading}>
      {tasks.length > 0 ? (
        <section aria-labelledby="staff-tasks" className="grid max-w-2xl gap-3">
          <h2 id="staff-tasks" className="text-xl font-semibold">
            {copy.tasksTitle}
          </h2>
          <ul className="border-b border-rule">
            {tasks.map((task) => (
              <li key={task} className="border-t border-rule">
                <Link href={STAFF_TASK_LINKS[task].href} className="group flex items-center justify-between gap-4 py-4 focus-visible:outline-2 focus-visible:outline-ink">
                  <span className="grid gap-0.5">
                    <span className="text-lg font-semibold text-clay underline-offset-4 group-hover:underline">{copy.tasks[task].name}</span>
                    <span className="text-base text-muted">{copy.tasks[task].hint}</span>
                  </span>
                  <ChevronRightIcon className="size-5 shrink-0 text-clay" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {missing.length > 0 ? (
        <section aria-labelledby="staff-missing" className="grid max-w-2xl gap-1 rounded-lg border border-rule p-4 text-base md:p-6">
          <h2 id="staff-missing" className="text-xl font-semibold">
            {copy.missingTitle}
          </h2>
          <p>{missing.map((step) => copy.missing[step]).join(" ")}</p>
          <p className="text-muted">{copy.askOwner}</p>
        </section>
      ) : null}
      <Link href={PARTNER_ROUTES[opens]} className={`${actionClassName("primary")} justify-self-start`}>
        {copy.open[opens]}
      </Link>
    </Screen>
  );
}
