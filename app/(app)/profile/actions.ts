"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { setAccountImage } from "@/lib/auth/account-settings";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { reportError, withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { loadMembership } from "@/lib/organizations/workspace";
import { PROFILE_COPY } from "@/lib/profile-copy";
import { checkProfilePicture, profilePictureUrl } from "@/lib/profile/picture-rules";
import { deleteProfilePicture, saveProfilePicture } from "@/lib/profile/picture-queries";


/** What the picture form shows after a submit. */
export type PictureFormState = { notice: string } | { error: string } | null;

async function requireUser() {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

/** Saves the resized picture the browser sent and points the account at it. */
export const uploadProfilePictureAction = withErrorReporting(
  { operation: "profile.upload_picture" },
  async (_previous: PictureFormState, formData: FormData): Promise<PictureFormState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PROFILE_COPY[await getLocale()].picture;
    const errors = copy.errors;

    const file = formData.get("picture");
    if (!(file instanceof Blob)) return { error: errors.missing };
    const limited = await refusedByLimit("uploadPicture", { account: user.id }, { isPartner: (await loadMembership(user.id)) !== null });
    if (limited) return { error: limited };
    const data = new Uint8Array(await file.arrayBuffer());
    const check = checkProfilePicture(data);
    if (!check.ok) return { error: errors[check.reason] };

    const version = await saveProfilePicture(getDb(), { userId: user.id, contentType: check.contentType, data, now: new Date() });
    const result = await setAccountImage(profilePictureUrl(user.id, version));
    if (!result.ok) {
      await reportError(new Error(`Better Auth update_user failed: ${result.code ?? "no code"}`), {
        operation: "profile.upload_picture",
        userId: user.id,
        details: { code: result.code, status: result.status },
      });
      return { error: errors.failed };
    }

    refresh();
    return { notice: copy.saved };
  },
);

/** Removes the uploaded picture; the account goes back to showing initials. */
export const removeProfilePictureAction = withErrorReporting(
  { operation: "profile.remove_picture" },
  async (): Promise<PictureFormState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PROFILE_COPY[await getLocale()].picture;
    const errors = copy.errors;

    const result = await setAccountImage(null);
    if (!result.ok) {
      await reportError(new Error(`Better Auth update_user failed: ${result.code ?? "no code"}`), {
        operation: "profile.remove_picture",
        userId: user.id,
        details: { code: result.code, status: result.status },
      });
      return { error: errors.failed };
    }
    // Only once the account no longer points at it, so the header never shows a missing picture.
    await deleteProfilePicture(getDb(), user.id);

    refresh();
    return { notice: copy.removed };
  },
);
