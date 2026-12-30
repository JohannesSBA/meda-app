import { PencilIcon } from "@/app/(app)/_components/icons";
import { removeProfilePictureAction, uploadProfilePictureAction } from "@/app/(app)/profile/actions";
import { PictureForm } from "@/app/(app)/profile/_components/picture-form";
import { Sheet } from "@/components/ui/sheet";
import type { Locale } from "@/lib/i18n/locales";
import { PROFILE_COPY } from "@/lib/profile-copy";

const SHEET_ID = "edit-picture";

/** The pencil on the person's own picture, and the sheet it opens to change or remove it. */
export function EditPicture({ hasPicture, locale }: { hasPicture: boolean; locale: Locale }) {
  const copy = PROFILE_COPY[locale].picture;
  return (
    <>
      <button
        type="button"
        popoverTarget={SHEET_ID}
        aria-label={copy.edit}
        className="absolute -right-2.5 -bottom-2.5 grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ink"
      >
        <span className="grid size-8 place-items-center rounded-full border-2 border-paper bg-ink text-paper">
          <PencilIcon className="size-4" />
        </span>
      </button>
      <Sheet id={SHEET_ID} title={copy.title} close={copy.close}>
        <div className="grid gap-4">
          <p className="text-base text-muted">{copy.hint}</p>
          <PictureForm hasPicture={hasPicture} uploadAction={uploadProfilePictureAction} removeAction={removeProfilePictureAction} />
        </div>
      </Sheet>
    </>
  );
}
