"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { loadMembership } from "@/lib/organizations/workspace";
import { PICTURES_COPY } from "@/lib/pictures-copy";
import type { PictureOwner } from "@/lib/pictures/rules";
import { makeCover, removePicture, uploadPicture } from "@/lib/pictures/service";
import { isUuid } from "@/lib/uuid";

/** What the gallery editor shows after a change. */
export type GalleryFormState = { notice: string } | { error: string } | null;

async function requireUser() {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

/** The owner the form was bound to; it travels through the browser, so it is checked again here. */
function parseOwner(owner: PictureOwner): PictureOwner | null {
  if (!owner || (owner.kind !== "event" && owner.kind !== "group") || !isUuid(owner.id)) return null;
  return { kind: owner.kind, id: owner.id };
}

function pictureId(formData: FormData): string {
  const value = formData.get("pictureId");
  return typeof value === "string" ? value : "";
}

/** Adds the picture the browser resized and sent. Bound to its event or group. */
export const uploadPictureAction = withErrorReporting(
  { operation: "pictures.upload_action" },
  async (bound: PictureOwner, _previous: GalleryFormState, formData: FormData): Promise<GalleryFormState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PICTURES_COPY[await getLocale()];
    const owner = parseOwner(bound);
    if (!owner) return { error: copy.errors["not-allowed"] };
    const file = formData.get("picture");
    if (!(file instanceof Blob)) return { error: copy.errors.missing };

    const limited = await refusedByLimit("uploadPicture", { account: user.id }, { isPartner: (await loadMembership(user.id)) !== null });
    if (limited) return { error: limited };
    const result = await uploadPicture({ owner, userId: user.id, data: new Uint8Array(await file.arrayBuffer()), now: new Date() });
    if (!result.ok) return { error: copy.errors[result.reason] };
    refresh();
    return { notice: copy.saved };
  },
);

export const removePictureAction = withErrorReporting(
  { operation: "pictures.remove_action" },
  async (bound: PictureOwner, _previous: GalleryFormState, formData: FormData): Promise<GalleryFormState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PICTURES_COPY[await getLocale()];
    const owner = parseOwner(bound);
    if (!owner) return { error: copy.errors["not-allowed"] };
    const result = await removePicture({ owner, userId: user.id, pictureId: pictureId(formData) });
    if (!result.ok) return { error: copy.errors[result.reason] };
    refresh();
    return { notice: copy.removed };
  },
);

export const makeCoverAction = withErrorReporting(
  { operation: "pictures.cover_action" },
  async (bound: PictureOwner, _previous: GalleryFormState, formData: FormData): Promise<GalleryFormState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PICTURES_COPY[await getLocale()];
    const owner = parseOwner(bound);
    if (!owner) return { error: copy.errors["not-allowed"] };
    const result = await makeCover({ owner, userId: user.id, pictureId: pictureId(formData) });
    if (!result.ok) return { error: copy.errors[result.reason] };
    refresh();
    return { notice: copy.coverSaved };
  },
);
