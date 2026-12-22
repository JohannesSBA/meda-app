import Link from "next/link";
import type { ReactNode } from "react";
import { acceptPartnerInviteAction } from "@/app/(app)/partner-invite/[code]/actions";
import { AcceptInviteForm } from "@/app/(app)/partner-invite/[code]/_components/accept-invite-form";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { signInPathFor } from "@/lib/auth/return-path";
import { getSignedInUser, SIGN_IN_PATH, SIGN_UP_PATH } from "@/lib/auth/server";
import { getLocale } from "@/lib/i18n/server";
import { loadPartnerInvite } from "@/lib/organizations/service";
import { PARTNER_INVITE_COPY } from "@/lib/partner-invite-copy";
import { PARTNER_ROUTES, partnerInvitePath } from "@/lib/routes";

function Message({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="grid gap-6">
      <div className="grid max-w-prose gap-3">
        <h1 className="font-title text-4xl break-words md:text-5xl">{title}</h1>
        <p className="text-lg break-words text-muted">{body}</p>
      </div>
      {children}
    </div>
  );
}

/** What the invite is for and the next step: sign up, accept, or why it can't be used. */
export async function PartnerInviteView({ params }: { params: PageProps<"/partner-invite/[code]">["params"] }) {
  const [{ code }, user, locale] = await Promise.all([params, getSignedInUser(), getLocale()]);
  const copy = PARTNER_INVITE_COPY[locale];
  const view = await loadPartnerInvite({ code, user, now: new Date() });
  // The proxy keeps this page's path while they sign up, so they come back here to accept.
  const returnTo = partnerInvitePath(code);
  const signIn = (
    <Link href={signInPathFor(SIGN_IN_PATH, returnTo)} className={TEXT_LINK}>
      {copy.signIn}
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
        <Message title={copy.title[view.role](view.organizationName)} body={copy.readyBody[view.role](view.email)}>
          <AcceptInviteForm action={acceptPartnerInviteAction.bind(null, code)} />
        </Message>
      );
    case "sign-up":
      return (
        <Message title={copy.title[view.role](view.organizationName)} body={copy.signUpBody[view.role](view.email)}>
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
    default: {
      const problem = copy.problems[view.state];
      return (
        <Message title={problem.title} body={problem.body}>
          {view.state === "invalid" && !user ? <p className="text-base">{signIn}</p> : null}
        </Message>
      );
    }
  }
}
