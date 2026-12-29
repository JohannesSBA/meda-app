import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PlaceForm } from "@/app/(partner)/partner/settings/_components/place-form";
import { savePlaceStepAction } from "@/app/(setup)/partner/setup/place-actions";
import { FirstStep } from "@/app/(setup)/partner/setup/_components/first-step";
import { OffersForm } from "@/app/(setup)/partner/setup/_components/offers-form";
import { PitchesStep } from "@/app/(setup)/partner/setup/_components/pitches-step";
import { StepFrame } from "@/app/(setup)/partner/setup/_components/step-frame";
import { StepNav } from "@/app/(setup)/partner/setup/_components/step-nav";
import { TeamStep } from "@/app/(setup)/partner/setup/_components/team-step";
import { getLocale } from "@/lib/i18n/server";
import { mapTiles } from "@/lib/maps/tiles";
import { isSetupStep, stepsFor } from "@/lib/organizations/setup-rules";
import { requireSetup } from "@/lib/organizations/setup-service";
import { loadPitchesWithHours, loadTeam, loadVenuePlace } from "@/lib/organizations/workspace";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { FIRST_THINGS, PARTNER_ROUTES } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: PARTNER_SETUP_COPY[await getLocale()].metaTitle, robots: { index: false } };
}

/** One step of setting up a new partner (MED-76). */
export default async function SetupStepPage({ params, searchParams }: PageProps<"/partner/setup/[step]">) {
  const [{ step }, { workspace, setup }, locale] = await Promise.all([params, requireSetup(), getLocale()]);
  if (!isSetupStep(step)) notFound();
  const { offers } = setup;
  const steps = stepsFor(offers);
  // An old link to a step that doesn't fit what they do.
  if (!steps.includes(step)) redirect(PARTNER_ROUTES.setup);
  const copy = PARTNER_SETUP_COPY[locale];
  const { pitch, invite, add } = await searchParams;
  const editing = typeof pitch === "string" ? pitch : undefined;
  const isDone = setup.done.includes(step);
  // Saving the place goes on, and "Just me" is the way past the team.
  const hasButton = step === "place" ? !isDone : step === "team" ? isDone || invite !== undefined : true;
  const nav = <StepNav step={step} offers={offers} isDone={isDone} hasButton={hasButton} locale={locale} />;
  return (
    <StepFrame number={steps.indexOf(step) + 1} count={steps.length} locale={locale}>
      <div className="grid gap-3">
        <h1 className="font-title text-4xl text-balance break-words md:text-5xl">{step === "welcome" ? copy.welcome.title(workspace.organizationName) : copy.steps[step].title}</h1>
        <p className="max-w-prose text-lg text-muted">{step === "welcome" ? copy.welcome.body : copy.steps[step].body}</p>
      </div>
      {step === "welcome" ? (
        <OffersForm offers={offers} />
      ) : step === "pitches" ? (
        <PitchesStep pitches={await loadPitchesWithHours(workspace.organizationId)} editing={editing} nav={nav} locale={locale} />
      ) : step === "team" ? (
        <TeamStep team={await loadTeam(workspace.organizationId)} isInviting={invite !== undefined} now={new Date()} nav={nav} locale={locale} />
      ) : step === "place" ? (
        <>
          <PlaceForm place={await loadVenuePlace(workspace.organizationId)} tiles={mapTiles()} action={savePlaceStepAction} goOnLabel={copy.saveAndGoOn} />
          <div className="grid gap-3">
            {!isDone && offers !== "events" ? <p className="max-w-prose text-base text-muted">{copy.placeSkipped}</p> : null}
            {nav}
          </div>
        </>
      ) : (
        <>
          {isDone ? <p className="text-lg font-medium">{copy.done}</p> : <FirstStep offers={offers} picked={FIRST_THINGS.find((thing) => thing === add) ?? null} venue={workspace} locale={locale} />}
          {nav}
        </>
      )}
    </StepFrame>
  );
}
