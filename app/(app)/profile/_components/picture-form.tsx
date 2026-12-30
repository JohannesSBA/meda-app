"use client";

import { startTransition, useActionState, useEffect, useRef, useTransition } from "react";
import type { PictureFormState } from "@/app/(app)/profile/actions";
import { resizePicture } from "@/app/(app)/profile/_components/resize-picture";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast, useToast } from "@/components/ui/toaster";
import { actionClassName } from "@/components/ui/action-styles";
import { PROFILE_COPY } from "@/lib/profile-copy";
import { useLocale } from "@/lib/i18n/locale-context";

type PictureFormProps = {
  hasPicture: boolean;
  uploadAction: (previous: PictureFormState, formData: FormData) => Promise<PictureFormState>;
  removeAction: (previous: PictureFormState) => Promise<PictureFormState>;
  /** Swappable so tests don't need a real canvas. */
  resize?: (file: Blob) => Promise<Blob>;
};

/** Choose a new profile picture (resized in the browser before it uploads) or remove the current one. */
export function PictureForm({ hasPicture, uploadAction, removeAction, resize = resizePicture }: PictureFormProps) {
  const copy = PROFILE_COPY[useLocale()].picture;
  const [uploadState, upload, isUploading] = useActionState(uploadAction, null);
  const [removeState, remove, isRemoving] = useActionState(removeAction, null);
  const toast = useToast();
  const [isResizing, startResizing] = useTransition();

  // Saved or removed: the sheet it may be in has done its job.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if ([uploadState, removeState].some((state) => state && "notice" in state)) root.current?.closest<HTMLElement>("[popover]")?.hidePopover?.();
  }, [uploadState, removeState]);

  const isBusy = isUploading || isRemoving || isResizing;

  function onChoose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    startResizing(async () => {
      let picture: Blob;
      try {
        picture = await resize(file);
      } catch {
        // The browser couldn't decode it (not an image, or a format it doesn't know): nothing to report.
        toast({ kind: "error", text: copy.errors.unreadable });
        return;
      }
      const formData = new FormData();
      formData.set("picture", picture, "picture");
      // Work after an await isn't part of the outer transition any more, so start another.
      startTransition(() => upload(formData));
    });
  }

  return (
    <div ref={root} className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <label
          className={actionClassName(
            "primary",
            `has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink ${isBusy ? "pointer-events-none opacity-70" : "cursor-pointer"}`,
          )}
        >
          {isUploading || isResizing ? copy.uploading : hasPicture ? copy.change : copy.choose}
          <input
            type="file"
            name="picture"
            accept="image/*"
            disabled={isBusy}
            onChange={onChoose}
            className="sr-only"
          />
        </label>
        {hasPicture ? (
          <form action={remove}>
            <ActionButton type="submit" variant="quiet" disabled={isBusy}>
              {isRemoving ? copy.removing : copy.remove}
            </ActionButton>
          </form>
        ) : null}
      </div>
      <ActionToast state={uploadState} />
      <ActionToast state={removeState} />
    </div>
  );
}
