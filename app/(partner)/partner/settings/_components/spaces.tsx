import { SpaceNameForm } from "@/app/(partner)/partner/settings/_components/space-name-form";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { addSpaceAction, renameSpaceAction, restoreSpaceAction, retireSpaceAction } from "@/app/(partner)/partner/settings/space-actions";
import type { OrganizationSpaceRow } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/locales";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";

/** The partner's pitches and rooms, for its owner to list, rename and retire (MED-58). */
export function Spaces({ spaces, locale }: { spaces: OrganizationSpaceRow[]; locale: Locale }) {
  const copy = PARTNER_SPACES_COPY[locale];
  return (
    <>
      <p className="text-base text-muted">{copy.intro}</p>
      {spaces.length > 0 ? (
        <ul className="divide-y divide-rule border-y border-rule">
          {spaces.map(({ id, name, retiredAt }) => (
            <li key={id} className="py-3">
              {retiredAt ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-medium break-words text-muted">{name}</p>
                    <p className="text-base text-muted">{copy.retired}</p>
                  </div>
                  <TeamButton action={restoreSpaceAction.bind(null, id)} label={copy.restore.submit} name={copy.restore.name(name)} />
                </div>
              ) : (
                <>
                  <p className="text-lg font-medium break-words">{name}</p>
                  <details>
                    <summary aria-label={`${copy.rename.open}: ${name}`} className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">
                      {copy.rename.open}
                    </summary>
                    <div className="grid gap-6 py-2">
                      <SpaceNameForm id={`space-${id}`} action={renameSpaceAction.bind(null, id)} name={name} />
                      <div className="grid gap-3">
                        <p className="text-base">{copy.retire.body(name)}</p>
                        <TeamButton action={retireSpaceAction.bind(null, id)} label={copy.retire.submit(name)} />
                      </div>
                    </div>
                  </details>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <SpaceNameForm id="new-space" action={addSpaceAction} />
    </>
  );
}
