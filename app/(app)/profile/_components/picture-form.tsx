"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import type { PictureFormState } from "@/app/(app)/profile/actions";
import { resizePicture } from "@/app/(app)/profile/_components/resize-picture";
import { ERROR_BOX } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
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
  const [readError, setReadError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<"upload" | "remove" | null>(null);
  const [isResizing, startResizing] = useTransition();

  const isBusy = isUploading || isRemoving || isResizing;
  const latest = readError ? { error: readError } : lastAction === "remove" ? removeState : uploadState;

  function onChoose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setReadError(null);
    startResizing(async () => {
      let picture: Blob;
      try {
        picture = await resize(file);
      } catch {
        // The browser couldn't decode it (not an image, or a format it doesn't know): nothing to report.
        setReadError(copy.errors.unreadable);
        return;
      }
      const formData = new FormData();
      formData.set("picture", picture, "picture");
      setLastAction("upload");
      // Work after an await isn't part of the outer transition any more, so start another.
      startTransition(() => upload(formData));
    });
  }

  return (
    <div className="grid gap-3">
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
          <form action={remove} onSubmit={() => setLastAction("remove")}>
            <ActionButton type="submit" variant="quiet" disabled={isBusy}>
              {isRemoving ? copy.removing : copy.remove}
            </ActionButton>
          </form>
        ) : null}
      </div>
      <p aria-live="polite" className="min-h-6 text-base">
        {latest && "notice" in latest ? latest.notice : null}
      </p>
      {latest && "error" in latest ? (
        <p role="alert" className={ERROR_BOX}>
          {latest.error}
        </p>
      ) : null}
    </div>
  );
}
