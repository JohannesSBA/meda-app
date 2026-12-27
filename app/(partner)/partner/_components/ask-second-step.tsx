import { cookies } from "next/headers";
import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { actionClassName } from "@/components/ui/action-styles";
import { askSecondStepLaterAction } from "@/app/(partner)/partner/second-step-actions";
import { loadSecondStep } from "@/lib/auth/second-step";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { ASK_LATER_COOKIE } from "@/lib/auth/second-step-ask";
import { SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import { isSettingUp } from "@/lib/organizations/setup-service";
import { requireWorkspace } from "@/lib/organizations/workspace";

/** Asks a partner's owner to turn the second step on (MED-44). They can say not now, and are asked again after a month. It waits until they are through with setting up (MED-76). */
export async function AskSecondStep() {
  const [workspace, locale, jar] = await Promise.all([requireWorkspace(), getLocale(), cookies()]);
  if (workspace.role !== "owner" || jar.has(ASK_LATER_COOKIE)) return null;
  if (await isSettingUp(workspace)) return null;
  if ((await loadSecondStep(workspace.user.id)).isOn) return null;
  const copy = SECOND_STEP_COPY[locale].ask;
  return (
    <section aria-labelledby="ask-second-step" className="grid gap-4 rounded-lg border border-rule p-4 md:p-6">
      <div className="grid gap-1">
        <h2 id="ask-second-step" className="text-xl font-semibold">
          {copy.title}
        </h2>
        <p className="max-w-prose text-base text-muted">{copy.body}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href={SIGNED_IN_ROUTES.setUpSecondStep} className={actionClassName("primary")}>
          {copy.setUp}
        </Link>
        <form action={askSecondStepLaterAction}>
          <ActionButton type="submit" variant="quiet">
            {copy.later}
          </ActionButton>
        </form>
      </div>
    </section>
  );
}
