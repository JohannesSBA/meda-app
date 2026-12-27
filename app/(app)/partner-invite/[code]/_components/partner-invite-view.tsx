import Link from "next/link";
import type { ReactNode } from "react";
import { acceptPartnerInviteAction } from "@/app/(app)/partner-invite/[code]/actions";
import { InviteSteps } from "@/app/_components/invite-steps";
import { LanguageChoice } from "@/app/_components/language-switch";
import { AcceptInviteForm } from "@/app/(app)/partner-invite/[code]/_components/accept-invite-form";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { signInPathFor } from "@/lib/auth/return-path";
import { getSignedInUser, SIGN_IN_PATH, SIGN_UP_PATH } from "@/lib/auth/server";
import { getLocale, hasChosenLocale } from "@/lib/i18n/server";
import { INVITE_STEPS_COPY } from "@/lib/invite-steps-copy";
import type { OrganizationRole } from "@/lib/organizations/rules";
import { loadPartnerInvite } from "@/lib/organizations/service";
import { PARTNER_INVITE_COPY } from "@/lib/partner-invite-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { legalPath, PARTNER_ROUTES, partnerInvitePath } from "@/lib/routes";

function Message({ title, body, steps, children }: { title: string; body: string; /** Where they are on the way in, above the title. */ steps?: ReactNode; children?: ReactNode }) {
  return (
    <div className="grid gap-6">
      {steps}
      <div className="grid max-w-prose gap-3">
        <h1 className="font-title text-4xl break-words md:text-5xl">{title}</h1>
        <p className="text-lg break-words text-muted">{body}</p>
      </div>
      {children}
    </div>
  );
}

const invitedAs = (role: OrganizationRole) => (role === "owner" ? "owner" : "staff");

/** What the invite is for and the next step: sign up, accept, or why it can't be used. */
export async function PartnerInviteView({ params }: { params: PageProps<"/partner-invite/[code]">["params"] }) {
  const [{ code }, user, locale, hasPicked] = await Promise.all([params, getSignedInUser(), getLocale(), hasChosenLocale()]);
  const copy = PARTNER_INVITE_COPY[locale];
  const { roles } = PARTNER_WORKSPACE_COPY[locale].team;
  const view = await loadPartnerInvite({ code, user, now: new Date() });
  // The proxy keeps this page's path while they sign up, so they come back here to accept.
  const returnTo = partnerInvitePath(code);
  const signIn = (
    <Link href={signInPathFor(SIGN_IN_PATH, returnTo)} className={TEXT_LINK}>
      {copy.signIn}
    </Link>
  );

  const contact = (
    <Link href={legalPath("contact")} className={`${TEXT_LINK} justify-self-start text-base`}>
      {copy.contactMeda}
    </Link>
  );

  switch (view.state) {
    case "accepted":
      return (
        <Message title={copy.acceptedTitle(view.organizationName)} body={copy.acceptedBody}>
          <Link href={PARTNER_ROUTES.calendar} className={actionClassName("primary", "justify-self-start")}>
            {copy.openWorkspace}
          </Link>
        </Message>
      );
    case "ready":
      return (
        <Message title={copy.title[invitedAs(view.role)](view.organizationName)} body={copy.readyBody[invitedAs(view.role)](view.email, roles[view.role])} steps={<InviteSteps current="join" locale={locale} />}>
          <AcceptInviteForm action={acceptPartnerInviteAction.bind(null, code)} />
        </Message>
      );
    case "sign-up":
      return (
        <Message title={copy.title[invitedAs(view.role)](view.organizationName)} body={copy.signUpBody[invitedAs(view.role)](view.email, roles[view.role])} steps={<InviteSteps current="account" locale={locale} />}>
          {/* Until they pick one, the page only guesses from the browser. */}
          {hasPicked ? null : <LanguageChoice locale={locale} label={INVITE_STEPS_COPY[locale].language} />}
          <Link href={signInPathFor(SIGN_UP_PATH, returnTo)} className={actionClassName("primary", "justify-self-start")}>
            {copy.createAccount}
          </Link>
          <p className="text-base text-muted">
            {copy.haveAccount} {signIn}
          </p>
        </Message>
      );
    case "wrong-email":
      return <Message title={copy.wrongEmailTitle} body={copy.wrongEmailBody(view.email, user?.email ?? "")} />;
    case "expired":
      return (
        <Message title={copy.expired.title} body={copy.expired.body[invitedAs(view.role)](view.organizationName)}>
          {view.role === "owner" ? contact : null}
        </Message>
      );
    default: {
      const problem = copy.problems[view.state];
      return (
        <Message title={problem.title} body={problem.body}>
          {view.state === "invalid" ? (
            <p className="flex flex-wrap gap-x-6 gap-y-2 text-base">
              {user ? null : signIn}
              {contact}
            </p>
          ) : null}
        </Message>
      );
    }
  }
}
