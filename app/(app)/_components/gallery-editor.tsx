"use client";

import Image from "next/image";
import { startTransition, useActionState, useTransition } from "react";
import type { GalleryFormState } from "@/app/(app)/_actions/pictures";
import { resizeGalleryPicture } from "@/app/(app)/_components/resize-gallery-picture";
import { actionClassName } from "@/components/ui/action-styles";
import { ActionToast, useToast } from "@/components/ui/toaster";
import { useLocale } from "@/lib/i18n/locale-context";
import { PICTURES_COPY } from "@/lib/pictures-copy";
import { GALLERY_MAX } from "@/lib/pictures/rules";
import type { GalleryPicture } from "@/lib/pictures/gallery";

/** Small text buttons under each picture, still a full tap target. */
const PICTURE_BUTTON =
  "min-h-11 rounded-sm text-base font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-wait disabled:opacity-70";

type Action = (previous: GalleryFormState, formData: FormData) => Promise<GalleryFormState>;

type GalleryEditorProps = {
  pictures: GalleryPicture[];
  /** False when picture storage isn't set up: the editor says so instead of offering an upload. */
  enabled: boolean;
  hint: string;
  uploadAction: Action;
  removeAction: Action;
  coverAction: Action;
  /** Swappable so tests don't need a real canvas. */
  resize?: (file: Blob) => Promise<Blob>;
};

/**
 * The host's or organizer's controls for a gallery (issue #78): add a picture (resized in the
 * browser first), pick the cover, remove one.
 */
export function GalleryEditor({ pictures, enabled, hint, uploadAction, removeAction, coverAction, resize = resizeGalleryPicture }: GalleryEditorProps) {
  const copy = PICTURES_COPY[useLocale()];
  const [uploadState, upload, isUploading] = useActionState(uploadAction, null);
  const [removeState, remove, isRemoving] = useActionState(removeAction, null);
  const [coverState, cover, isCovering] = useActionState(coverAction, null);
  const toast = useToast();
  const [isResizing, startResizing] = useTransition();

  const isBusy = isUploading || isRemoving || isCovering || isResizing;
  const full = pictures.length >= GALLERY_MAX;

  function onChoose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    startResizing(async () => {
      let picture: Blob;
      try {
        picture = await resize(file);
      } catch {
        toast({ kind: "error", text: copy.errors.unreadable });
        return;
      }
      const formData = new FormData();
      formData.set("picture", picture, "picture");
      startTransition(() => upload(formData));
    });
  }

  return (
    <div className="grid gap-4">
      <p className="max-w-prose text-base text-muted">{hint}</p>
      {pictures.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {pictures.map((picture, index) => (
            <li key={picture.id} className="grid content-start gap-2">
              <div className="relative">
                <Image
                  src={picture.url}
                  alt=""
                  width={480}
                  height={360}
                  unoptimized
                  className={`aspect-[4/3] w-full rounded-md bg-rule/40 object-cover ${picture.isCover ? "ring-2 ring-pitch ring-offset-2 ring-offset-paper" : ""}`}
                />
                {picture.isCover ? (
                  <span className="absolute top-2 left-2 rounded-sm bg-pitch px-2 py-0.5 text-sm font-semibold text-chalk">{copy.cover}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {picture.isCover ? null : (
                  <form action={cover}>
                    <input type="hidden" name="pictureId" value={picture.id} />
                    <button type="submit" className={PICTURE_BUTTON} disabled={isBusy} aria-label={copy.makeCoverLabel(index + 1)}>
                      {copy.makeCover}
                    </button>
                  </form>
                )}
                <form action={remove}>
                  <input type="hidden" name="pictureId" value={picture.id} />
                  <button type="submit" className={PICTURE_BUTTON} disabled={isBusy} aria-label={copy.removeLabel(index + 1)}>
                    {copy.remove}
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {!enabled ? (
        <p className="max-w-prose text-base">{copy.off}</p>
      ) : full ? (
        <p className="max-w-prose text-base">{copy.full}</p>
      ) : (
        <label
          className={actionClassName(
            pictures.length === 0 ? "primary" : "quiet",
            `justify-self-start has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink ${isBusy ? "pointer-events-none opacity-70" : "cursor-pointer"}`,
          )}
        >
          {isUploading || isResizing ? copy.uploading : copy.add}
          <input type="file" name="picture" accept="image/*" disabled={isBusy} onChange={onChoose} className="sr-only" />
        </label>
      )}

      <ActionToast state={uploadState} />
      <ActionToast state={removeState} />
      <ActionToast state={coverState} />
    </div>
  );
}
